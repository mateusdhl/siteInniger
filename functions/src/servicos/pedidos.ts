import { FieldValue, Timestamp, type Transaction } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { adminDb } from "../config/firebaseAdmin";
import { obterConfiguracao } from "../config/ambiente";
import { falhar, type Usuario } from "../nucleo/api";
import { atualizacaoPagamentoValida, gerarCodigoPedido, transicaoPermitida } from "../dominio/pedido";
import { obterProvedorPagamento, provedoresAtivos } from "../integracoes/pagamentos/provedores";
import { ErroProvedorPagamento, type SituacaoPagamentoExterna } from "../integracoes/pagamentos/tipos";
import { enviarEmail } from "../integracoes/email/email";
import { emailAdministrativo, emailPedido, type ModeloPedido } from "../integracoes/email/modelos";
import type { EnderecoEntrega, MetodoPagamento, OpcaoFrete, Pedido, StatusPagamento, StatusPedido } from "../types/loja";
import { avaliarCupom, calcularLinhas, cotarFrete, lerProdutos, ufPorCep, type ItemSolicitado } from "./carrinho";
import { obterConfiguracaoLoja } from "./configuracaoLoja";
import { ajustesDoPedido, aplicarAjustes, ErroEstoque, haEstoqueParaItens } from "./estoque";
import { sincronizarProdutoPublico } from "./catalogo";

/* =========================================================
   PEDIDOS
========================================================= */

export interface EntradaPedido {
  itens: ItemSolicitado[];
  cliente: { nome: string; email: string; telefone: string; cpf: string };
  endereco: EnderecoEntrega;
  freteId: string;
  cupom: string | null;
  pagamento: { provedor: string; metodo: MetodoPagamento };
  observacao: string | null;
  chaveIdempotencia: string;
}

export interface ResultadoPedido {
  pedidoId: string;
  codigo: string;
  pagamento: { provedor: string; urlPagamento: string | null; pixCopiaECola: string | null; expiraEm: string | null; erro: string | null };
}

/** Data (America/Sao_Paulo) usada nos indicadores diários. */
export function chaveDia(data = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(data);
}

function incrementarIndicadores(t: Transaction, campos: Record<string, number>, data = new Date()): void {
  const atualizacao: Record<string, unknown> = { dia: chaveDia(data), atualizadoEm: FieldValue.serverTimestamp() };
  for (const [campo, valor] of Object.entries(campos)) if (valor !== 0) atualizacao[campo] = FieldValue.increment(valor);
  t.set(adminDb.collection("indicadores").doc(`dia-${chaveDia(data)}`), atualizacao, { merge: true });
}

function evento(status: string, por: Pedido["historico"][number]["por"], nota: string | null = null) {
  return { status, em: Timestamp.now(), por, nota };
}

async function sincronizarProdutos(ids: string[]): Promise<void> {
  await Promise.all(ids.map((id) => sincronizarProdutoPublico(id).catch((erro) => logger.warn("SYNC_CATALOGO_FALHOU", { id, erro: String(erro) }))));
}

export async function notificarPedido(pedidoId: string, modelo: ModeloPedido): Promise<void> {
  try {
    const doc = await adminDb.collection("pedidos").doc(pedidoId).get();
    if (!doc.exists) return;
    const config = await obterConfiguracaoLoja();
    await enviarEmail(emailPedido(modelo, pedidoId, doc.data() as Pedido, obterConfiguracao().urlLoja, config.mostrarItensNosEmails));
    if (modelo === "pagamento_aprovado") await alertarEquipe(pedidoId, "Novo pedido pago", "Um pedido foi pago e está pronto para separação.");
  } catch (erro) {
    logger.warn("NOTIFICACAO_PEDIDO_FALHOU", { pedidoId, modelo, erro: String(erro) });
  }
}

/** Alerta interno (INNIGER_EMAIL_ADMIN). Sem dados do cliente no corpo: só o código e o link do painel. */
async function alertarEquipe(pedidoId: string, assunto: string, mensagem: string): Promise<void> {
  const config = obterConfiguracao();
  if (!config.email.copiaAdministrativa) return;
  try {
    await enviarEmail(emailAdministrativo(config.urlLoja, config.email.copiaAdministrativa, `${assunto} • ${pedidoId}`, mensagem, `${config.urlLoja}/admin/pedidos/${pedidoId}`));
  } catch (erro) {
    logger.warn("ALERTA_EQUIPE_FALHOU", { pedidoId, erro: String(erro) });
  }
}

/* =========================================================
   CRIAR PEDIDO
========================================================= */

export async function criarPedido(entrada: EntradaPedido, usuario: Usuario): Promise<ResultadoPedido> {
  const config = obterConfiguracao();
  const configuracaoLoja = await obterConfiguracaoLoja();
  if (usuario.anonimo && !configuracaoLoja.permitirCompraVisitante) {
    falhar("unauthenticated", "Faça login ou crie uma conta para finalizar a compra.");
  }

  const bloqueio = usuario.anonimo ? null : await adminDb.collection("clientes").doc(usuario.uid).get();
  if (bloqueio?.data()?.bloqueado === true) falhar("permission-denied", "Não foi possível finalizar a compra. Fale com o atendimento.");

  const provedor = obterProvedorPagamento(entrada.pagamento.provedor);
  if (!provedor || !provedoresAtivos(config).some((p) => p.id === provedor.id) || !provedor.metodos.includes(entrada.pagamento.metodo)) {
    falhar("failed-precondition", "Forma de pagamento indisponível.");
  }

  const chaveIdem = adminDb.collection("idempotencia").doc(`${usuario.uid}_${entrada.chaveIdempotencia}`);
  const existente = await chaveIdem.get();
  if (existente.exists) return retomarPedidoExistente(existente.data()!.pedidoId as string, usuario.uid);

  // 1) Cotação fora da transação (frete pode depender de API externa).
  const uf = ufPorCep(entrada.endereco.cep);
  if (!uf) falhar("invalid-argument", "CEP inválido.");
  const previa = calcularLinhas(await lerProdutos(entrada.itens.map((i) => i.produtoId)), entrada.itens);
  if (previa.problemas.length > 0 || previa.linhas.length === 0) {
    falhar("failed-precondition", "Alguns itens do carrinho mudaram. Revise o carrinho.", { problemas: previa.problemas });
  }
  const cupomPrevio = await avaliarCupom(entrada.cupom, previa.linhas, usuario.uid);
  const opcoesFrete = await cotarFrete(configuracaoLoja, { cep: entrada.endereco.cep, uf: uf }, previa, cupomPrevio.resultado?.freteGratis ?? false);
  const frete: OpcaoFrete | undefined = opcoesFrete.find((o) => o.id === entrada.freteId);
  if (!frete) falhar("failed-precondition", "A opção de frete escolhida não está mais disponível. Recalcule o frete.");

  // 2) Transação: revalida tudo, reserva estoque e grava o pedido.
  const agora = Date.now();
  const reservaMinutos = provedor.id === "pix_manual" ? config.pagamento.pixManual.expiracaoHoras * 60 : config.pagamento.reservaMinutos;
  let pedidoId = "";
  let produtosComMudanca: string[] = [];

  try {
    await adminDb.runTransaction(async (t) => {
      const idem = await t.get(chaveIdem);
      if (idem.exists) {
        pedidoId = idem.data()!.pedidoId as string;
        return;
      }
      const produtos = await lerProdutos(entrada.itens.map((i) => i.produtoId), t);
      const resultado = calcularLinhas(produtos, entrada.itens, agora);
      if (resultado.problemas.length > 0) {
        falhar("failed-precondition", "Alguns itens do carrinho mudaram. Revise o carrinho.", { problemas: resultado.problemas });
      }
      if (resultado.subtotalCentavos !== previa.subtotalCentavos || resultado.pesoTotalGramas !== previa.pesoTotalGramas) {
        falhar("aborted", "Os valores do carrinho foram atualizados. Revise antes de continuar.");
      }
      if (resultado.subtotalCentavos < configuracaoLoja.pedidoMinimoCentavos) {
        falhar("failed-precondition", "O pedido não atingiu o valor mínimo da loja.");
      }
      const cupom = await avaliarCupom(entrada.cupom, resultado.linhas, usuario.uid, t);
      if (cupom.resultado && !cupom.resultado.valido) falhar("failed-precondition", cupom.resultado.mensagem ?? "Cupom inválido.");

      const desconto = cupom.resultado?.descontoCentavos ?? 0;
      const total = resultado.subtotalCentavos - desconto + frete.valorCentavos;
      if (total <= 0) falhar("failed-precondition", "Valor do pedido inválido.");

      // Código legível usado como ID do documento.
      let ref = adminDb.collection("pedidos").doc(gerarCodigoPedido());
      for (let tentativa = 0; tentativa < 3 && (await t.get(ref)).exists; tentativa++) {
        ref = adminDb.collection("pedidos").doc(gerarCodigoPedido());
      }
      pedidoId = ref.id;

      produtosComMudanca = aplicarAjustes(t, produtos, ajustesDoPedido(resultado.linhas, "reserva", pedidoId), `pedido:${pedidoId}`);

      if (cupom.cupom && cupom.resultado?.valido) {
        const cupomRef = adminDb.collection("cupons").doc(cupom.resultado.codigo);
        t.update(cupomRef, { usos: FieldValue.increment(1) });
        t.set(cupomRef.collection("usos").doc(usuario.uid), { quantidade: FieldValue.increment(1), ultimoPedido: pedidoId }, { merge: true });
      }

      const pedido: Pedido = {
        codigo: pedidoId,
        usuarioId: usuario.uid,
        visitante: usuario.anonimo,
        cliente: entrada.cliente,
        endereco: frete.provedor === "retirada" ? null : { ...entrada.endereco, uf: uf },
        itens: resultado.linhas.map(({ produtoId, variacaoId, sku, nome, variacaoNome, imagem, quantidade, precoUnitarioCentavos, totalCentavos, pesoGramas }) =>
          ({ produtoId, variacaoId, sku, nome, variacaoNome, imagem, quantidade, precoUnitarioCentavos, totalCentavos, pesoGramas })),
        valores: { subtotalCentavos: resultado.subtotalCentavos, descontoCentavos: desconto, freteCentavos: frete.valorCentavos, totalCentavos: total },
        cupom: cupom.resultado?.valido ? { codigo: cupom.resultado.codigo, descontoCentavos: desconto, freteGratis: cupom.resultado.freteGratis } : null,
        frete: frete,
        pagamento: {
          provedor: provedor.id,
          metodo: entrada.pagamento.metodo,
          status: "pendente",
          referenciaExterna: null,
          urlPagamento: null,
          pixCopiaECola: null,
          expiraEm: null,
          aprovadoEm: null,
          taxaCentavos: null,
          valorLiquidoCentavos: null,
          reembolsadoCentavos: 0,
        },
        status: "aguardando_pagamento",
        cancelamentoSolicitado: false,
        envio: { codigoRastreio: null, transportadora: null, urlRastreio: null, enviadoEm: null, entregueEm: null },
        estoque: { reservado: true, baixado: false, reservaExpiraEm: Timestamp.fromMillis(agora + reservaMinutos * 60_000) },
        historico: [evento("aguardando_pagamento", "cliente", "Pedido criado")],
        observacaoCliente: entrada.observacao,
        observacaoInterna: null,
        chaveIdempotencia: entrada.chaveIdempotencia,
        criadoEm: Timestamp.fromMillis(agora),
        atualizadoEm: Timestamp.fromMillis(agora),
      };
      t.create(ref, pedido);
      t.create(chaveIdem, { pedidoId, criadoEm: FieldValue.serverTimestamp(), expiraEm: Timestamp.fromMillis(agora + 7 * 86_400_000) });
      incrementarIndicadores(t, { pedidosCriados: 1 });
    });
  } catch (erro) {
    if (erro instanceof ErroEstoque) {
      falhar("failed-precondition", "Um dos produtos acabou de esgotar. Revise o carrinho.", { produtoId: erro.produtoId, disponivel: erro.disponivel });
    }
    throw erro;
  }

  await sincronizarProdutos(produtosComMudanca);
  const resultado = await gerarCobranca(pedidoId);
  void notificarPedido(pedidoId, "pedido_criado");
  return resultado;
}

async function retomarPedidoExistente(pedidoId: string, uid: string): Promise<ResultadoPedido> {
  const doc = await adminDb.collection("pedidos").doc(pedidoId).get();
  const pedido = doc.data() as Pedido | undefined;
  if (!pedido || pedido.usuarioId !== uid) falhar("not-found", "Pedido não encontrado.");
  if (pedido.status === "aguardando_pagamento" && !pedido.pagamento.urlPagamento && !pedido.pagamento.pixCopiaECola) {
    return gerarCobranca(pedidoId);
  }
  return {
    pedidoId,
    codigo: pedido.codigo,
    pagamento: {
      provedor: pedido.pagamento.provedor,
      urlPagamento: pedido.pagamento.urlPagamento,
      pixCopiaECola: pedido.pagamento.pixCopiaECola,
      expiraEm: pedido.pagamento.expiraEm?.toDate().toISOString() ?? null,
      erro: null,
    },
  };
}

/** Cria (ou recria) a cobrança no provedor. Pode ser repetido com segurança. */
export async function gerarCobranca(pedidoId: string, uidSolicitante?: string): Promise<ResultadoPedido> {
  const ref = adminDb.collection("pedidos").doc(pedidoId);
  const doc = await ref.get();
  const pedido = doc.data() as Pedido | undefined;
  if (!pedido || (uidSolicitante && pedido.usuarioId !== uidSolicitante)) falhar("not-found", "Pedido não encontrado.");
  if (pedido.status !== "aguardando_pagamento") falhar("failed-precondition", "Este pedido não aguarda pagamento.");
  const provedor = obterProvedorPagamento(pedido.pagamento.provedor);
  const config = obterConfiguracao();
  try {
    if (!provedor) throw new ErroProvedorPagamento("Provedor desconhecido", false);
    const cobranca = await provedor.criarCobranca({
      id: pedidoId,
      codigo: pedido.codigo,
      totalCentavos: pedido.valores.totalCentavos,
      cliente: pedido.cliente,
      itens: pedido.itens.map((i) => ({ sku: i.sku, quantidade: i.quantidade, precoUnitarioCentavos: i.precoUnitarioCentavos })),
      freteCentavos: pedido.valores.freteCentavos,
      descontoCentavos: pedido.valores.descontoCentavos,
    }, pedido.pagamento.metodo, config);
    const expira = cobranca.expiraEm ? Timestamp.fromDate(cobranca.expiraEm) : null;
    await ref.update({
      "pagamento.referenciaExterna": provedor.id === "mercadopago" ? null : cobranca.referenciaExterna,
      "pagamento.preferenciaExterna": cobranca.referenciaExterna,
      "pagamento.urlPagamento": cobranca.urlPagamento,
      "pagamento.pixCopiaECola": cobranca.pixCopiaECola,
      "pagamento.expiraEm": expira,
      ...(expira && expira.toMillis() > (pedido.estoque.reservaExpiraEm?.toMillis() ?? 0) ? { "estoque.reservaExpiraEm": expira } : {}),
      atualizadoEm: FieldValue.serverTimestamp(),
    });
    return {
      pedidoId,
      codigo: pedido.codigo,
      pagamento: { provedor: provedor.id, urlPagamento: cobranca.urlPagamento, pixCopiaECola: cobranca.pixCopiaECola, expiraEm: cobranca.expiraEm?.toISOString() ?? null, erro: null },
    };
  } catch (falha) {
    const erro = "Não foi possível iniciar o pagamento agora. Tente novamente em instantes.";
    logger.error("COBRANCA_FALHOU", { pedidoId, provedor: pedido.pagamento.provedor, erro: falha instanceof Error ? falha.message : String(falha) });
    return { pedidoId, codigo: pedido.codigo, pagamento: { provedor: pedido.pagamento.provedor, urlPagamento: null, pixCopiaECola: null, expiraEm: null, erro } };
  }
}

/* =========================================================
   RESULTADO DE PAGAMENTO (webhook, consulta ou confirmação manual)
========================================================= */

export interface AtualizacaoPagamento {
  status: StatusPagamento;
  referenciaExterna: string | null;
  valorCentavos: number | null;
  taxaCentavos?: number | null;
  valorLiquidoCentavos?: number | null;
  metodo?: MetodoPagamento | null;
  reembolsadoCentavos?: number;
  origem: "gateway" | "administrador" | "sistema";
  responsavel: string;
  nota?: string | null;
}

export async function aplicarPagamento(pedidoId: string, atualizacao: AtualizacaoPagamento): Promise<{ alterado: boolean; status: StatusPedido | null }> {
  let modeloEmail: ModeloPedido | null = null;
  let produtosComMudanca: string[] = [];
  const ref = adminDb.collection("pedidos").doc(pedidoId);

  const resultado = await adminDb.runTransaction(async (t) => {
    const doc = await t.get(ref);
    if (!doc.exists) return { alterado: false, status: null };
    const pedido = doc.data() as Pedido;
    const atual = pedido.pagamento.status;
    if (!atualizacaoPagamentoValida(atual, atualizacao.status)) return { alterado: false, status: pedido.status };

    const campos: Record<string, unknown> = {
      "pagamento.status": atualizacao.status,
      atualizadoEm: FieldValue.serverTimestamp(),
    };
    if (atualizacao.referenciaExterna) campos["pagamento.referenciaExterna"] = atualizacao.referenciaExterna;
    if (atualizacao.metodo) campos["pagamento.metodo"] = atualizacao.metodo;
    if (atualizacao.taxaCentavos !== undefined) campos["pagamento.taxaCentavos"] = atualizacao.taxaCentavos;
    if (atualizacao.valorLiquidoCentavos !== undefined) campos["pagamento.valorLiquidoCentavos"] = atualizacao.valorLiquidoCentavos;
    const historico = [...pedido.historico];
    const nota = atualizacao.nota ?? null;
    let novoStatus: StatusPedido = pedido.status;
    const por = atualizacao.origem === "gateway" ? "gateway" : atualizacao.origem;

    if (atualizacao.status === "aprovado") {
      // Valor pago deve cobrir o total do pedido.
      if (atualizacao.valorCentavos !== null && atualizacao.valorCentavos < pedido.valores.totalCentavos) {
        campos["pagamento.status"] = "em_analise";
        campos.observacaoInterna = `Valor pago (${atualizacao.valorCentavos}) menor que o total (${pedido.valores.totalCentavos}). Verificar.`;
        historico.push(evento("pagamento_divergente", por, "Valor pago divergente do total"));
        campos.historico = historico;
        t.update(ref, campos);
        return { alterado: true, status: pedido.status };
      }
      const produtos = await lerProdutos(pedido.itens.map((i) => i.produtoId), t);
      if (pedido.status === "aguardando_pagamento" || pedido.status === "cancelado") {
        if (pedido.estoque.reservado) {
          produtosComMudanca = aplicarAjustes(t, produtos, ajustesDoPedido(pedido.itens, "venda", pedidoId), `pedido:${pedidoId}`, { contarVendas: true });
        } else {
          // Reserva expirou: baixa se ainda houver estoque; senão, sinaliza para reembolso.
          if (!haEstoqueParaItens(produtos, pedido.itens)) {
            campos.observacaoInterna = "Pagamento aprovado após o cancelamento, sem estoque disponível. Avaliar reembolso.";
            campos["pagamento.aprovadoEm"] = FieldValue.serverTimestamp();
            historico.push(evento("pagamento_sem_estoque", por, "Pagamento aprovado sem estoque"));
            campos.historico = historico;
            t.update(ref, campos);
            incrementarIndicadores(t, { pagamentosSemEstoque: 1 });
            return { alterado: true, status: pedido.status };
          }
          produtosComMudanca = aplicarAjustes(t, produtos, ajustesDoPedido(pedido.itens, "venda_sem_reserva", pedidoId), `pedido:${pedidoId}`, { contarVendas: true });
        }
        novoStatus = "pago";
        campos.status = "pago";
        campos["estoque.reservado"] = false;
        campos["estoque.baixado"] = true;
        campos["pagamento.aprovadoEm"] = FieldValue.serverTimestamp();
        historico.push(evento("pago", por, nota ?? "Pagamento aprovado"));
        modeloEmail = "pagamento_aprovado";
        incrementarIndicadores(t, {
          pedidosPagos: 1,
          faturamentoCentavos: pedido.valores.totalCentavos,
          descontoCentavos: pedido.valores.descontoCentavos,
          freteCentavos: pedido.valores.freteCentavos,
          taxasCentavos: atualizacao.taxaCentavos ?? 0,
          itensVendidos: pedido.itens.reduce((s, i) => s + i.quantidade, 0),
        });
        if (!pedido.visitante) {
          t.set(adminDb.collection("clientes").doc(pedido.usuarioId), {
            totalPedidos: FieldValue.increment(1),
            totalGastoCentavos: FieldValue.increment(pedido.valores.totalCentavos),
            ultimaCompraEm: FieldValue.serverTimestamp(),
          }, { merge: true });
        }
      }
    } else if (["cancelado", "expirado"].includes(atualizacao.status) && pedido.status === "aguardando_pagamento") {
      const produtos = await lerProdutos(pedido.itens.map((i) => i.produtoId), t);
      if (pedido.estoque.reservado) {
        produtosComMudanca = aplicarAjustes(t, produtos, ajustesDoPedido(pedido.itens, "liberacao", pedidoId), `pedido:${pedidoId}`);
      }
      novoStatus = "cancelado";
      campos.status = "cancelado";
      campos["estoque.reservado"] = false;
      historico.push(evento("cancelado", por, nota ?? (atualizacao.status === "expirado" ? "Pagamento não realizado no prazo" : "Pagamento cancelado")));
      modeloEmail = "pedido_cancelado";
      incrementarIndicadores(t, { pedidosCancelados: 1 });
    } else if (atualizacao.status === "reembolsado" || atualizacao.status === "estornado") {
      const valor = atualizacao.reembolsadoCentavos ?? pedido.valores.totalCentavos;
      campos["pagamento.reembolsadoCentavos"] = valor;
      if (transicaoPermitida(pedido.status, "reembolsado")) {
        if (pedido.estoque.baixado && (pedido.status === "pago" || pedido.status === "em_separacao")) {
          const produtos = await lerProdutos(pedido.itens.map((i) => i.produtoId), t);
          produtosComMudanca = aplicarAjustes(t, produtos, ajustesDoPedido(pedido.itens, "devolucao", pedidoId), `pedido:${pedidoId}`, { validarDisponibilidade: false });
          campos["estoque.baixado"] = false;
        }
        novoStatus = "reembolsado";
        campos.status = "reembolsado";
        modeloEmail = "pedido_reembolsado";
      }
      historico.push(evento(atualizacao.status, por, nota));
      incrementarIndicadores(t, { reembolsosCentavos: valor });
    } else {
      historico.push(evento(`pagamento_${atualizacao.status}`, por, nota));
    }
    campos.historico = historico;
    t.update(ref, campos);
    return { alterado: true, status: novoStatus };
  });

  await sincronizarProdutos(produtosComMudanca);
  if (modeloEmail) void notificarPedido(pedidoId, modeloEmail);
  return resultado;
}

/** Processa uma situação consultada no gateway (nunca confia no payload do webhook). */
export async function processarSituacaoExterna(situacao: SituacaoPagamentoExterna): Promise<void> {
  if (!situacao.pedidoId || !/^INN-[A-Z0-9]{8}$/.test(situacao.pedidoId)) {
    logger.warn("PAGAMENTO_SEM_PEDIDO", { referencia: situacao.referenciaExterna });
    return;
  }
  await aplicarPagamento(situacao.pedidoId, {
    status: situacao.status,
    referenciaExterna: situacao.referenciaExterna,
    valorCentavos: situacao.valorCentavos,
    taxaCentavos: situacao.taxaCentavos,
    valorLiquidoCentavos: situacao.valorLiquidoCentavos,
    metodo: situacao.metodo,
    reembolsadoCentavos: situacao.reembolsadoCentavos,
    origem: "gateway",
    responsavel: "gateway",
  });
}

/* =========================================================
   STATUS LOGÍSTICO (painel) E CANCELAMENTOS
========================================================= */

export async function atualizarStatusPedido(
  pedidoId: string,
  novoStatus: StatusPedido,
  responsavel: string,
  dados: { codigoRastreio?: string | null; transportadora?: string | null; urlRastreio?: string | null; nota?: string | null } = {},
): Promise<void> {
  let modelo: ModeloPedido | null = null;
  const ref = adminDb.collection("pedidos").doc(pedidoId);
  await adminDb.runTransaction(async (t) => {
    const doc = await t.get(ref);
    if (!doc.exists) falhar("not-found", "Pedido não encontrado.");
    const pedido = doc.data() as Pedido;
    if (!transicaoPermitida(pedido.status, novoStatus)) {
      falhar("failed-precondition", `Não é possível mudar de "${pedido.status}" para "${novoStatus}".`);
    }
    if (novoStatus === "cancelado" || novoStatus === "reembolsado" || novoStatus === "pago") {
      falhar("failed-precondition", "Use as ações de pagamento, cancelamento ou reembolso.");
    }
    const campos: Record<string, unknown> = { status: novoStatus, atualizadoEm: FieldValue.serverTimestamp() };
    if (novoStatus === "enviado") {
      if (!dados.codigoRastreio && pedido.frete.provedor !== "retirada") falhar("invalid-argument", "Informe o código de rastreamento.");
      campos["envio.codigoRastreio"] = dados.codigoRastreio ?? null;
      campos["envio.transportadora"] = dados.transportadora ?? pedido.frete.transportadora;
      campos["envio.urlRastreio"] = dados.urlRastreio ?? null;
      campos["envio.enviadoEm"] = FieldValue.serverTimestamp();
      modelo = "pedido_enviado";
    }
    if (novoStatus === "entregue") {
      campos["envio.entregueEm"] = FieldValue.serverTimestamp();
      modelo = "pedido_entregue";
    }
    campos.historico = [...pedido.historico, evento(novoStatus, "administrador", dados.nota ?? null)];
    campos.ultimoResponsavel = responsavel;
    t.update(ref, campos);
  });
  if (modelo) void notificarPedido(pedidoId, modelo);
}

/**
 * Cancelamento: libera reserva se não pago; se pago, tenta
 * reembolsar pelo provedor (quando suportado) e devolve o estoque.
 */
export async function cancelarPedido(
  pedidoId: string,
  origem: "cliente" | "administrador",
  responsavel: string,
  motivo: string,
): Promise<{ resultado: "cancelado" | "solicitado" | "reembolso_manual" }> {
  const ref = adminDb.collection("pedidos").doc(pedidoId);
  const doc = await ref.get();
  const pedido = doc.data() as Pedido | undefined;
  if (!pedido) falhar("not-found", "Pedido não encontrado.");

  if (pedido.status === "aguardando_pagamento") {
    await aplicarPagamento(pedidoId, { status: "cancelado", referenciaExterna: null, valorCentavos: null, origem: origem === "cliente" ? "sistema" : "administrador", responsavel, nota: motivo });
    return { resultado: "cancelado" };
  }
  if (origem === "cliente") {
    if (!["pago", "em_separacao"].includes(pedido.status)) falhar("failed-precondition", "Este pedido não pode mais ser cancelado pelo site. Fale com o atendimento.");
    await ref.update({
      cancelamentoSolicitado: true,
      historico: FieldValue.arrayUnion(evento("cancelamento_solicitado", "cliente", motivo)),
      atualizadoEm: FieldValue.serverTimestamp(),
    });
    void alertarEquipe(pedidoId, "Cancelamento solicitado", "O cliente pediu o cancelamento de um pedido já pago. Analise no painel.");
    return { resultado: "solicitado" };
  }
  if (!["pago", "em_separacao"].includes(pedido.status)) {
    falhar("failed-precondition", "Pedidos enviados devem ser tratados como devolução/reembolso.");
  }
  return reembolsarPedido(pedidoId, responsavel, motivo);
}

export async function reembolsarPedido(pedidoId: string, responsavel: string, motivo: string): Promise<{ resultado: "cancelado" | "reembolso_manual" }> {
  const doc = await adminDb.collection("pedidos").doc(pedidoId).get();
  const pedido = doc.data() as Pedido | undefined;
  if (!pedido) falhar("not-found", "Pedido não encontrado.");
  if (pedido.pagamento.status !== "aprovado") falhar("failed-precondition", "Somente pagamentos aprovados podem ser reembolsados.");
  const provedor = obterProvedorPagamento(pedido.pagamento.provedor);
  const config = obterConfiguracao();
  if (provedor?.reembolsar && pedido.pagamento.referenciaExterna) {
    try {
      await provedor.reembolsar(pedido.pagamento.referenciaExterna, null, config);
    } catch (erro) {
      logger.error("REEMBOLSO_FALHOU", { pedidoId, erro: String(erro) });
      falhar("unavailable", "O provedor de pagamento não confirmou o reembolso. Tente novamente ou faça pelo painel do provedor.");
    }
    await aplicarPagamento(pedidoId, { status: "reembolsado", referenciaExterna: null, valorCentavos: null, reembolsadoCentavos: pedido.valores.totalCentavos, origem: "administrador", responsavel, nota: motivo });
    return { resultado: "cancelado" };
  }
  // Pix direto: a devolução é feita pela loja no banco; aqui só registramos.
  await aplicarPagamento(pedidoId, { status: "reembolsado", referenciaExterna: null, valorCentavos: null, reembolsadoCentavos: pedido.valores.totalCentavos, origem: "administrador", responsavel, nota: `${motivo} (reembolso manual registrado)` });
  return { resultado: "reembolso_manual" };
}

/* =========================================================
   EXPIRAÇÃO DE RESERVAS (rotina agendada)
========================================================= */

export async function expirarReservas(limite = 100): Promise<number> {
  const vencidos = await adminDb.collection("pedidos")
    .where("status", "==", "aguardando_pagamento")
    .where("estoque.reservaExpiraEm", "<=", Timestamp.now())
    .orderBy("estoque.reservaExpiraEm")
    .limit(limite)
    .get();
  let total = 0;
  const config = obterConfiguracao();
  for (const doc of vencidos.docs) {
    const pedido = doc.data() as Pedido;
    // Antes de expirar, confere no gateway se houve pagamento não notificado.
    const provedor = obterProvedorPagamento(pedido.pagamento.provedor);
    if (provedor?.consultar && pedido.pagamento.referenciaExterna) {
      try {
        const situacao = await provedor.consultar(pedido.pagamento.referenciaExterna, config);
        if (situacao.status === "aprovado") {
          await processarSituacaoExterna({ ...situacao, pedidoId: doc.id });
          continue;
        }
      } catch {
        // segue para expiração
      }
    }
    const r = await aplicarPagamento(doc.id, { status: "expirado", referenciaExterna: null, valorCentavos: null, origem: "sistema", responsavel: "rotina" });
    if (r.alterado) total++;
  }
  return total;
}
