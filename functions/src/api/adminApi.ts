import { randomBytes } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { adminAuth, adminDb } from "../config/firebaseAdmin";
import { obterConfiguracao, SEGREDOS_LOJA } from "../config/ambiente";
import { acaoAdmin, criarApiAdmin, falhar, limparCacheAdministradores } from "../nucleo/api";
import { PERMISSOES, type CargoAdministrativo } from "../types/autenticacao";
import { cargoPermitidoNovoFuncionario, obterPermissoesCargo } from "../config/permissoes";
import { gerarSlug, mascararEmail } from "../dominio/texto";
import { ROTULOS_STATUS_PEDIDO } from "../dominio/pedido";
import { enviarEmail } from "../integracoes/email/email";
import { emailAtendimento } from "../integracoes/email/modelos";
import { obterProvedorPagamento } from "../integracoes/pagamentos/provedores";
import { reconstruirIndiceCatalogo, reconstruirVitrine, sincronizarProdutoPublico } from "../servicos/catalogo";
import { invalidarCacheConfiguracao, mesclarConfiguracao } from "../servicos/configuracaoLoja";
import { aplicarPagamento, atualizarStatusPedido, cancelarPedido, chaveDia, gerarCobranca, processarSituacaoExterna, reembolsarPedido } from "../servicos/pedidos";
import { alterarPublicacao, converterLegadoParaFormulario, esquemaProduto, movimentarEstoque, salvarProduto } from "../servicos/produtosAdmin";
import { CODIGO_CATEGORIA_PADRAO, gerarCodigoCategoria } from "../dominio/sku";
import { compararComSite, consultarSiteMiess, extrairSlugMiess } from "../servicos/conferenciaSite";
import { estoqueDisponivel } from "../dominio/precos";
import { registrarAuditoria, criarContextoAuditoria } from "../services/auditoriaService";
import type { Pedido, ProdutoLoja } from "../types/loja";

/* =========================================================
   API ADMINISTRATIVA (adminApi)
   Cada ação declara a permissão exigida. A verificação
   acontece no backend (nucleo/api.ts) a cada chamada.
========================================================= */

const idDoc = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const dataIso = z.string().datetime().nullable().default(null);
const paraTimestamp = (v: string | null) => (v ? Timestamp.fromDate(new Date(v)) : null);
const P = PERMISSOES;

async function auditar(uid: string, acao: string, entidade: { tipo: string; id: string }, descricao: string): Promise<void> {
  try {
    await registrarAuditoria({
      categoria: "auditoria",
      modulo: ({ produto: "produtos", pedido: "pedidos", cliente: "clientes", administrador: "administradores", relatorio: "pagamentos" } as Record<string, string>)[entidade.tipo] ?? "sistema",
      acao,
      severidade: "info",
      status: "sucesso",
      origem: "backend",
      descricao,
      ator: { uid, perfil: "administrador" },
      contexto: criarContextoAuditoria(),
      entidade,
    } as unknown as Parameters<typeof registrarAuditoria>[0]);
  } catch {
    // Auditoria nunca bloqueia a operação.
  }
}

const esquemaFaixa = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  nome: z.string().trim().min(2).max(60),
  transportadora: z.string().trim().min(2).max(60),
  ufs: z.array(z.string().regex(/^[A-Z]{2}$/)).max(27).default([]),
  cepInicio: z.string().regex(/^\d{8}$/).nullable().default(null),
  cepFim: z.string().regex(/^\d{8}$/).nullable().default(null),
  valorCentavos: z.number().int().min(0).max(1_000_000),
  pesoBaseGramas: z.number().int().min(0).max(100_000),
  valorKgAdicionalCentavos: z.number().int().min(0).max(100_000),
  prazoMinDias: z.number().int().min(0).max(90),
  prazoMaxDias: z.number().int().min(0).max(90),
  ativo: z.boolean(),
});

export const acoesAdmin = {
  /* ===================== PRODUTOS ===================== */

  produtoCarregar: acaoAdmin({
    permissao: P.PRODUTOS_VISUALIZAR,
    esquema: z.object({ id: idDoc }),
    async executar({ id }) {
      const doc = await adminDb.collection("produtos").doc(id).get();
      if (!doc.exists) falhar("not-found", "Produto não encontrado.");
      const dados = doc.data() as ProdutoLoja & Record<string, unknown>;
      if (dados.versaoSchema === 2) {
        return {
          legado: false,
          versao: dados.versao,
          status: dados.status,
          formulario: {
            ...dados,
            promocaoInicio: dados.promocaoInicio?.toDate().toISOString() ?? null,
            promocaoFim: dados.promocaoFim?.toDate().toISOString() ?? null,
            linkOrigem: dados.origem?.linkOrigem ?? null,
            controlarEstoque: dados.estoque.controlar,
            estoqueMinimo: dados.estoque.minimo,
            variacoes: dados.variacoes.map((v) => ({ ...v, controlarEstoque: v.estoque.controlar, estoqueMinimo: v.estoque.minimo })),
            criadoEm: undefined, atualizadoEm: undefined, publicadoEm: undefined,
          },
          estoque: { produto: dados.estoque, variacoes: dados.variacoes.map((v) => ({ id: v.id, nome: v.nome, estoque: v.estoque })) },
        };
      }
      return { legado: true, versao: (dados.versao as number) ?? 1, status: "rascunho", formulario: converterLegadoParaFormulario(dados as unknown as Parameters<typeof converterLegadoParaFormulario>[0]), estoque: null };
    },
  }),

  /* Somente leitura: compara preço e disponibilidade com o site do fornecedor. Não grava nada. */
  produtoConferirComSite: acaoAdmin({
    permissao: P.PRODUTOS_VISUALIZAR,
    limite: [20, 60],
    esquema: z.object({ id: idDoc }),
    async executar({ id }) {
      const doc = await adminDb.collection("produtos").doc(id).get();
      if (!doc.exists) falhar("not-found", "Produto não encontrado.");
      const dados = doc.data() as ProdutoLoja;
      const link = dados.origem?.linkOrigem ?? null;
      if (!link) return { situacao: "sem_link" as const };
      const slug = extrairSlugMiess(link);
      if (!slug) falhar("failed-precondition", "O link de origem não é de um produto Miess válido.");
      if ((dados.variacoes ?? []).length > 0) return { situacao: "com_variacoes" as const };
      const consulta = await consultarSiteMiess(slug);
      if (consulta.situacao !== "ok") return { situacao: consulta.situacao };
      const comparacao = compararComSite(
        {
          precoCentavos: dados.precoCentavos,
          precoPromocionalCentavos: dados.precoPromocionalCentavos,
          controlaEstoque: dados.estoque.controlar,
          estoqueDisponivel: estoqueDisponivel(dados.estoque),
        },
        consulta.site,
      );
      return { situacao: "ok" as const, comparacao, consultadoEm: new Date().toISOString() };
    },
  }),

  produtoSalvar: acaoAdmin({
    permissao: P.PRODUTOS_EDITAR,
    limite: [30, 60],
    esquema: z.object({
      id: idDoc.nullable(),
      novoId: idDoc.nullable().default(null),
      versao: z.number().int().nullable().default(null),
      produto: esquemaProduto,
      estoqueInicial: z.number().int().min(0).max(100000).default(0),
    }),
    async executar({ id, novoId, versao, produto, estoqueInicial }, { admin }) {
      if (!id && !admin.permissoes.has(P.PRODUTOS_CRIAR)) falhar("permission-denied", "Você não tem permissão para cadastrar produtos.");
      const custoVisivel = admin.permissoes.has(P.PRECIFICACAO_EDITAR) || admin.permissoes.has(P.PRECIFICACAO_VISUALIZAR);
      if (!custoVisivel && id) {
        // Quem não vê custos não pode sobrescrevê-los.
        const atual = await adminDb.collection("produtos").doc(id).get();
        produto.custoCentavos = (atual.data()?.custoCentavos as number | null) ?? null;
      }
      const r = await salvarProduto(id, produto, versao, estoqueInicial, admin.uid, id ? null : novoId);
      await auditar(admin.uid, id ? "PRODUTO_ATUALIZADO" : "PRODUTO_CRIADO", { tipo: "produto", id: r.id }, `Produto ${r.sku} salvo.`);
      return r;
    },
  }),

  produtoPublicacao: acaoAdmin({
    permissao: P.PRODUTOS_PUBLICAR,
    esquema: z.object({ id: idDoc, status: z.enum(["publicado", "rascunho", "arquivado"]) }),
    async executar({ id, status }, { admin }) {
      if (status === "arquivado" && !admin.permissoes.has(P.PRODUTOS_ARQUIVAR)) falhar("permission-denied", "Sem permissão para arquivar.");
      await alterarPublicacao(id, status, admin.uid);
      await auditar(admin.uid, "PRODUTO_STATUS", { tipo: "produto", id }, `Status alterado para ${status}.`);
      return { status };
    },
  }),

  estoqueMovimentar: acaoAdmin({
    permissao: P.ESTOQUE_AJUSTAR,
    esquema: z.object({
      produtoId: idDoc,
      variacaoId: z.string().max(40).nullable().default(null),
      tipo: z.enum(["entrada", "saida", "ajuste"]),
      quantidade: z.number().int().min(0).max(100000),
      motivo: z.string().trim().min(3).max(300),
    }),
    async executar(d, { admin }) {
      if (d.tipo !== "ajuste" && d.quantidade === 0) falhar("invalid-argument", "Informe uma quantidade maior que zero.");
      return movimentarEstoque(d.produtoId, d.variacaoId, d.tipo, d.quantidade, d.motivo, admin.uid);
    },
  }),

  catalogoReconstruir: acaoAdmin({
    permissao: P.PRODUTOS_PUBLICAR,
    limite: [3, 600],
    esquema: z.object({}),
    async executar() {
      const total = await reconstruirIndiceCatalogo();
      await reconstruirVitrine();
      return { produtos: total };
    },
  }),

  /* ===================== CATEGORIAS ===================== */

  categoriaSalvar: acaoAdmin({
    permissao: P.CATEGORIAS_GERENCIAR,
    esquema: z.object({
      id: idDoc.nullable(),
      nome: z.string().trim().min(2).max(60),
      slug: z.string().regex(/^[a-z0-9-]{0,60}$/).optional(),
      codigo: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3}$/, "O código deve ter 3 letras ou números.").nullable().default(null),
      descricao: z.string().trim().max(500).default(""),
      paiId: idDoc.nullable().default(null),
      imagemUrl: z.string().url().max(2000).nullable().default(null),
      ordem: z.number().int().min(0).max(999).default(0),
      ativa: z.boolean().default(true),
      seoTitulo: z.string().trim().max(70).nullable().default(null),
      seoDescricao: z.string().trim().max(170).nullable().default(null),
    }),
    async executar({ id, ...dados }, { admin }) {
      const slug = dados.slug || gerarSlug(dados.nome);

      // Código usado no SKU: único entre categorias, fixo depois de criado.
      if (dados.codigo === CODIGO_CATEGORIA_PADRAO) falhar("invalid-argument", "O código GER é reservado para produtos sem categoria.");
      const todas = await adminDb.collection("categorias").select("codigo").get();
      const ocupados = new Set<string>([
        CODIGO_CATEGORIA_PADRAO,
        ...todas.docs.filter((d) => d.id !== id).map((d) => d.data().codigo as string | undefined).filter((c): c is string => Boolean(c)),
      ]);
      const codigoAtual = id ? ((await adminDb.collection("categorias").doc(id).get()).data()?.codigo as string | undefined) ?? null : null;
      if (codigoAtual && dados.codigo && dados.codigo !== codigoAtual) falhar("invalid-argument", "O código de uma categoria não pode ser alterado depois de criado.");
      let codigo = codigoAtual ?? dados.codigo;
      if (codigo && ocupados.has(codigo)) falhar("already-exists", "Este código já é usado por outra categoria.");
      if (!codigo) {
        codigo = gerarCodigoCategoria(dados.nome, ocupados);
        if (!codigo) falhar("failed-precondition", "Não foi possível gerar um código automático. Informe um código de 3 letras.");
      }

      const duplicada = await adminDb.collection("categorias").where("slug", "==", slug).limit(2).get();
      if (duplicada.docs.some((d) => d.id !== id)) falhar("already-exists", "Já existe uma categoria com este endereço.");
      if (dados.paiId && dados.paiId === id) falhar("invalid-argument", "Uma categoria não pode ser subcategoria de si mesma.");
      if (dados.paiId) {
        const pai = await adminDb.collection("categorias").doc(dados.paiId).get();
        if (!pai.exists) falhar("not-found", "Categoria-mãe não encontrada.");
        if (pai.data()?.paiId) falhar("invalid-argument", "Use no máximo dois níveis (categoria e subcategoria).");
      }
      const ref = id ? adminDb.collection("categorias").doc(id) : adminDb.collection("categorias").doc();
      await ref.set({ ...dados, codigo, slug, atualizadoEm: FieldValue.serverTimestamp(), atualizadoPor: admin.uid }, { merge: true });
      await reconstruirVitrine();
      return { id: ref.id, slug, codigo };
    },
  }),

  /* ===================== MARKETING ===================== */

  bannerSalvar: acaoAdmin({
    permissao: P.MARKETING_GERENCIAR,
    esquema: z.object({
      id: idDoc.nullable(),
      titulo: z.string().trim().max(90).default(""),
      subtitulo: z.string().trim().max(200).default(""),
      imagemUrl: z.string().url().max(2000).nullable().default(null),
      imagemMobileUrl: z.string().url().max(2000).nullable().default(null),
      link: z.string().max(300).regex(/^(\/|https:\/\/)/, "Use um caminho interno (/...) ou https").nullable().default(null),
      textoBotao: z.string().trim().max(30).nullable().default(null),
      posicao: z.enum(["hero", "faixa", "promocional"]).default("hero"),
      ordem: z.number().int().min(0).max(99).default(0),
      ativo: z.boolean().default(true),
      inicio: dataIso,
      fim: dataIso,
    }),
    async executar({ id, inicio, fim, ...dados }, { admin }) {
      const ref = id ? adminDb.collection("banners").doc(id) : adminDb.collection("banners").doc();
      await ref.set({ ...dados, inicio: paraTimestamp(inicio), fim: paraTimestamp(fim), atualizadoEm: FieldValue.serverTimestamp(), atualizadoPor: admin.uid });
      await reconstruirVitrine();
      return { id: ref.id };
    },
  }),

  bannerExcluir: acaoAdmin({
    permissao: P.MARKETING_GERENCIAR,
    esquema: z.object({ id: idDoc }),
    async executar({ id }) {
      await adminDb.collection("banners").doc(id).delete();
      await reconstruirVitrine();
      return { excluido: true };
    },
  }),

  cupomSalvar: acaoAdmin({
    permissao: P.MARKETING_GERENCIAR,
    esquema: z.object({
      codigo: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, "Use de 3 a 30 letras, números, - ou _"),
      descricao: z.string().trim().max(120).default(""),
      tipo: z.enum(["percentual", "valor_fixo", "frete_gratis"]),
      valor: z.number().int().min(0).max(10_000_000),
      minimoCentavos: z.number().int().min(0).default(0),
      maximoDescontoCentavos: z.number().int().min(0).nullable().default(null),
      inicio: dataIso,
      fim: dataIso,
      limiteUsos: z.number().int().min(1).nullable().default(null),
      limitePorCliente: z.number().int().min(1).nullable().default(null),
      categoriaIds: z.array(idDoc).max(20).default([]),
      ativo: z.boolean().default(true),
    }).refine((c) => c.tipo !== "percentual" || (c.valor > 0 && c.valor <= 9000), { message: "Percentual entre 0,01% e 90%", path: ["valor"] }),
    async executar({ inicio, fim, ...dados }, { admin }) {
      const ref = adminDb.collection("cupons").doc(dados.codigo);
      const atual = await ref.get();
      await ref.set({
        ...dados,
        inicio: paraTimestamp(inicio),
        fim: paraTimestamp(fim),
        usos: atual.data()?.usos ?? 0,
        atualizadoEm: FieldValue.serverTimestamp(),
        atualizadoPor: admin.uid,
      });
      return { codigo: dados.codigo };
    },
  }),

  /* ===================== CONFIGURAÇÕES ===================== */

  configuracaoSalvar: acaoAdmin({
    permissao: P.CONFIGURACOES_EDITAR,
    esquema: z.object({
      frete: z.object({
        freteGratisAcimaCentavos: z.number().int().min(0).nullable(),
        freteGratisUfs: z.array(z.string().regex(/^[A-Z]{2}$/)).max(27),
        diasManuseio: z.number().int().min(0).max(30),
        faixas: z.array(esquemaFaixa).max(60),
        retirada: z.object({ ativo: z.boolean(), descricao: z.string().trim().max(200), prazoDias: z.number().int().min(0).max(30) }),
      }),
      mostrarItensNosEmails: z.boolean(),
      estoqueBaixoPadrao: z.number().int().min(0).max(1000),
      pedidoMinimoCentavos: z.number().int().min(0).max(10_000_000),
      permitirCompraVisitante: z.boolean(),
      loja: z.object({
        nome: z.string().trim().min(2).max(60),
        emailAtendimento: z.string().trim().email().max(160),
        whatsapp: z.string().trim().regex(/^\d{10,13}$/).nullable(),
        cnpj: z.string().trim().regex(/^\d{14}$/).nullable(),
        razaoSocial: z.string().trim().max(120).nullable(),
        endereco: z.string().trim().max(300).nullable(),
        instagram: z.string().trim().max(60).nullable(),
        textoAvisoTopo: z.string().trim().max(120).nullable(),
      }),
    }),
    async executar(dados, { admin }) {
      await adminDb.collection("configuracoes").doc("loja").set({ ...mesclarConfiguracao(dados), atualizadoEm: FieldValue.serverTimestamp(), atualizadoPor: admin.uid });
      invalidarCacheConfiguracao();
      await reconstruirVitrine();
      await auditar(admin.uid, "CONFIGURACAO_ALTERADA", { tipo: "configuracao", id: "loja" }, "Configurações da loja alteradas.");
      return { salvo: true };
    },
  }),

  configuracaoCarregar: acaoAdmin({
    permissao: P.CONFIGURACOES_VISUALIZAR,
    esquema: z.object({}),
    async executar() {
      const doc = await adminDb.collection("configuracoes").doc("loja").get();
      const config = obterConfiguracao();
      return {
        configuracao: mesclarConfiguracao(doc.data()),
        integracoes: {
          pagamento: config.pagamento.provedores.map((id) => ({ id, disponivel: obterProvedorPagamento(id)?.disponivel(config) ?? false })),
          frete: config.frete.provedores,
          melhorEnvioConfigurado: config.frete.melhorEnvio.token !== null && config.frete.cepOrigem.length === 8,
          email: { provedor: config.email.provedor, configurado: config.email.provedor === "console" || config.email.apiKey !== null },
          urlLoja: config.urlLoja,
        },
      };
    },
  }),

  /* ===================== PEDIDOS ===================== */

  pedidoStatus: acaoAdmin({
    permissao: P.PEDIDOS_GERENCIAR,
    esquema: z.object({
      pedidoId: idDoc,
      status: z.enum(["em_separacao", "enviado", "entregue"]),
      codigoRastreio: z.string().trim().max(40).nullable().default(null),
      transportadora: z.string().trim().max(60).nullable().default(null),
      urlRastreio: z.string().url().max(500).nullable().default(null),
      nota: z.string().trim().max(300).nullable().default(null),
    }),
    async executar({ pedidoId, status, ...dados }, { admin }) {
      await atualizarStatusPedido(pedidoId, status, admin.uid, dados);
      return { status };
    },
  }),

  pedidoConfirmarPagamento: acaoAdmin({
    permissao: [P.PEDIDOS_GERENCIAR, P.PAGAMENTOS_VISUALIZAR],
    esquema: z.object({ pedidoId: idDoc, nota: z.string().trim().min(3).max(300) }),
    async executar({ pedidoId, nota }, { admin }) {
      const doc = await adminDb.collection("pedidos").doc(pedidoId).get();
      const pedido = doc.data() as Pedido | undefined;
      if (!pedido) falhar("not-found", "Pedido não encontrado.");
      if (obterProvedorPagamento(pedido.pagamento.provedor)?.confirmacaoAutomatica) {
        falhar("failed-precondition", "Este pagamento é confirmado automaticamente pelo provedor. Use 'Consultar provedor'.");
      }
      const r = await aplicarPagamento(pedidoId, {
        status: "aprovado", referenciaExterna: pedido.pagamento.referenciaExterna, valorCentavos: pedido.valores.totalCentavos,
        taxaCentavos: 0, origem: "administrador", responsavel: admin.uid, nota: `Pix conferido no extrato: ${nota}`,
      });
      await auditar(admin.uid, "PAGAMENTO_CONFIRMADO_MANUAL", { tipo: "pedido", id: pedidoId }, "Pagamento Pix confirmado manualmente.");
      return r;
    },
  }),

  pedidoConsultarProvedor: acaoAdmin({
    permissao: P.PAGAMENTOS_VISUALIZAR,
    esquema: z.object({ pedidoId: idDoc }),
    async executar({ pedidoId }) {
      const doc = await adminDb.collection("pedidos").doc(pedidoId).get();
      const pedido = doc.data() as Pedido | undefined;
      if (!pedido) falhar("not-found", "Pedido não encontrado.");
      const provedor = obterProvedorPagamento(pedido.pagamento.provedor);
      if (!provedor?.consultar || !pedido.pagamento.referenciaExterna) falhar("failed-precondition", "Não há pagamento registrado no provedor para consultar.");
      const situacao = await provedor.consultar!(pedido.pagamento.referenciaExterna!, obterConfiguracao());
      await processarSituacaoExterna({ ...situacao, pedidoId });
      return { status: situacao.status };
    },
  }),

  pedidoReenviarCobranca: acaoAdmin({
    permissao: P.PEDIDOS_GERENCIAR,
    esquema: z.object({ pedidoId: idDoc }),
    async executar({ pedidoId }) {
      return gerarCobranca(pedidoId);
    },
  }),

  pedidoCancelar: acaoAdmin({
    permissao: P.PEDIDOS_CANCELAR,
    esquema: z.object({ pedidoId: idDoc, motivo: z.string().trim().min(3).max(300) }),
    async executar({ pedidoId, motivo }, { admin }) {
      const doc = await adminDb.collection("pedidos").doc(pedidoId).get();
      const pago = (doc.data() as Pedido | undefined)?.pagamento.status === "aprovado";
      if (pago && !admin.permissoes.has(P.PAGAMENTOS_ESTORNAR)) falhar("permission-denied", "Pedidos pagos exigem permissão de estorno.");
      const r = await cancelarPedido(pedidoId, "administrador", admin.uid, motivo);
      await auditar(admin.uid, "PEDIDO_CANCELADO", { tipo: "pedido", id: pedidoId }, motivo);
      return r;
    },
  }),

  pedidoReembolsar: acaoAdmin({
    permissao: P.PAGAMENTOS_ESTORNAR,
    esquema: z.object({ pedidoId: idDoc, motivo: z.string().trim().min(3).max(300) }),
    async executar({ pedidoId, motivo }, { admin }) {
      const r = await reembolsarPedido(pedidoId, admin.uid, motivo);
      await auditar(admin.uid, "PEDIDO_REEMBOLSADO", { tipo: "pedido", id: pedidoId }, motivo);
      return r;
    },
  }),

  pedidoNota: acaoAdmin({
    permissao: P.PEDIDOS_GERENCIAR,
    esquema: z.object({ pedidoId: idDoc, nota: z.string().trim().max(1000) }),
    async executar({ pedidoId, nota }) {
      await adminDb.collection("pedidos").doc(pedidoId).update({ observacaoInterna: nota || null, atualizadoEm: FieldValue.serverTimestamp() });
      return { salvo: true };
    },
  }),

  /* ===================== CLIENTES E ATENDIMENTO ===================== */

  clienteBloquear: acaoAdmin({
    permissao: P.CLIENTES_GERENCIAR,
    esquema: z.object({ uid: idDoc, bloqueado: z.boolean(), justificativa: z.string().trim().min(5).max(300) }),
    async executar({ uid, bloqueado, justificativa }, { admin }) {
      const alvo = await adminDb.collection("administradores").doc(uid).get();
      if (alvo.exists) falhar("failed-precondition", "Contas administrativas são gerenciadas em Usuários administrativos.");
      await adminDb.collection("clientes").doc(uid).set({
        bloqueado,
        bloqueio: { justificativa, por: admin.uid, em: FieldValue.serverTimestamp() },
      }, { merge: true });
      await adminAuth.updateUser(uid, { disabled: bloqueado });
      if (bloqueado) await adminAuth.revokeRefreshTokens(uid);
      await auditar(admin.uid, bloqueado ? "CLIENTE_BLOQUEADO" : "CLIENTE_DESBLOQUEADO", { tipo: "cliente", id: uid }, justificativa);
      return { bloqueado };
    },
  }),

  chamadoResponder: acaoAdmin({
    permissao: P.ATENDIMENTO_RESPONDER,
    esquema: z.object({ chamadoId: idDoc, mensagem: z.string().trim().max(3000).default(""), status: z.enum(["aberto", "respondido", "resolvido"]).default("respondido") }),
    async executar({ chamadoId, mensagem, status }, { admin }) {
      const ref = adminDb.collection("chamados").doc(chamadoId);
      const doc = await ref.get();
      if (!doc.exists) falhar("not-found", "Chamado não encontrado.");
      await ref.update({
        ...(mensagem ? { mensagens: FieldValue.arrayUnion({ autor: "equipe", texto: mensagem, em: new Date(), por: admin.uid }) } : {}),
        status,
        atualizadoEm: FieldValue.serverTimestamp(),
      });
      const email = doc.data()?.emailContato as string | null;
      if (mensagem && email) void enviarEmail(emailAtendimento(obterConfiguracao().urlLoja, email, (doc.data()?.nomeContato as string) ?? "", chamadoId));
      return { status };
    },
  }),

  avaliacaoModerar: acaoAdmin({
    permissao: P.AVALIACOES_MODERAR,
    esquema: z.object({ id: z.string().max(260), status: z.enum(["aprovada", "rejeitada"]) }),
    async executar({ id, status }) {
      const ref = adminDb.collection("avaliacoes").doc(id);
      const doc = await ref.get();
      if (!doc.exists) falhar("not-found", "Avaliação não encontrada.");
      await ref.update({ status, moderadoEm: FieldValue.serverTimestamp() });
      const produtoId = doc.data()!.produtoId as string;
      const aprovadas = await adminDb.collection("avaliacoes").where("produtoId", "==", produtoId).where("status", "==", "aprovada").get();
      const notas = aprovadas.docs.map((d) => d.data().nota as number);
      await adminDb.collection("produtos").doc(produtoId).update({
        avaliacaoMedia: notas.length ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10 : null,
        totalAvaliacoes: notas.length,
      });
      await sincronizarProdutoPublico(produtoId);
      return { status };
    },
  }),

  /* ===================== DASHBOARD E FINANCEIRO ===================== */

  dashboardResumo: acaoAdmin({
    permissao: P.DASHBOARD_VISUALIZAR,
    esquema: z.object({ dias: z.number().int().min(1).max(90).default(30) }),
    async executar({ dias }, { admin }) {
      const inicio = new Date(Date.now() - (dias * 2 - 1) * 86_400_000);
      const indicadores = await adminDb.collection("indicadores")
        .where("dia", ">=", chaveDia(inicio)).orderBy("dia").limit(200).get();
      const serie = indicadores.docs.map((d) => d.data());
      const corte = chaveDia(new Date(Date.now() - (dias - 1) * 86_400_000));
      const somar = (lista: Record<string, unknown>[], campo: string) => lista.reduce((s, i) => s + (Number(i[campo]) || 0), 0);
      const atual = serie.filter((s) => String(s.dia) >= corte);
      const anterior = serie.filter((s) => String(s.dia) < corte);
      const resumo = (lista: Record<string, unknown>[]) => {
        const pagos = somar(lista, "pedidosPagos");
        const faturamento = somar(lista, "faturamentoCentavos");
        return {
          pedidosCriados: somar(lista, "pedidosCriados"),
          pedidosPagos: pagos,
          faturamentoCentavos: faturamento,
          ticketMedioCentavos: pagos ? Math.round(faturamento / pagos) : 0,
          itensVendidos: somar(lista, "itensVendidos"),
          cancelados: somar(lista, "pedidosCancelados"),
          reembolsosCentavos: somar(lista, "reembolsosCentavos"),
          taxasCentavos: somar(lista, "taxasCentavos"),
        };
      };
      const contar = async (consulta: FirebaseFirestore.Query) => (await consulta.count().get()).data().count;
      const pedidos = adminDb.collection("pedidos");
      const veProdutos = admin.permissoes.has(P.PRODUTOS_VISUALIZAR);
      const [aguardando, aPreparar, emSeparacao, cancelamentos, chamados, estoqueBaixo, maisVendidos] = await Promise.all([
        contar(pedidos.where("status", "==", "aguardando_pagamento")),
        contar(pedidos.where("status", "==", "pago")),
        contar(pedidos.where("status", "==", "em_separacao")),
        contar(pedidos.where("cancelamentoSolicitado", "==", true).where("status", "in", ["pago", "em_separacao"])),
        admin.permissoes.has(P.ATENDIMENTO_VISUALIZAR) ? contar(adminDb.collection("chamados").where("status", "==", "aberto")) : Promise.resolve(null),
        veProdutos ? adminDb.collection("produtos").where("alertaEstoque", "==", true).where("status", "==", "publicado").limit(10).get() : null,
        veProdutos ? adminDb.collection("produtos").where("status", "==", "publicado").orderBy("vendas", "desc").limit(5).get() : null,
      ]);
      const veFinanceiro = admin.permissoes.has(P.INDICADORES_VISUALIZAR) || admin.permissoes.has(P.FINANCEIRO_VISUALIZAR);
      return {
        dias,
        atual: veFinanceiro ? resumo(atual) : null,
        anterior: veFinanceiro ? resumo(anterior) : null,
        serie: veFinanceiro ? atual.map((s) => ({ dia: s.dia, faturamentoCentavos: Number(s.faturamentoCentavos) || 0, pedidosPagos: Number(s.pedidosPagos) || 0, pedidosCriados: Number(s.pedidosCriados) || 0 })) : [],
        filas: { aguardandoPagamento: aguardando, aPreparar, emSeparacao, cancelamentosSolicitados: cancelamentos, chamadosAbertos: chamados },
        estoqueBaixo: estoqueBaixo?.docs.map((d) => {
          const p = d.data() as ProdutoLoja;
          return { id: d.id, nome: p.nome, sku: p.sku, fisico: p.estoque.fisico, reservado: p.estoque.reservado, minimo: p.estoque.minimo, variacoes: p.variacoes.filter((v) => v.ativo && v.estoque.fisico - v.estoque.reservado <= v.estoque.minimo).map((v) => ({ nome: v.nome, disponivel: v.estoque.fisico - v.estoque.reservado })) };
        }) ?? [],
        maisVendidos: maisVendidos?.docs.map((d) => ({ id: d.id, nome: d.data().nome as string, vendas: (d.data().vendas as number) ?? 0 })) ?? [],
      };
    },
  }),

  financeiroRelatorio: acaoAdmin({
    permissao: P.FINANCEIRO_VISUALIZAR,
    limite: [20, 60],
    esquema: z.object({ inicio: z.string().datetime(), fim: z.string().datetime(), formato: z.enum(["resumo", "csv"]).default("resumo") }),
    async executar({ inicio, fim, formato }, { admin }) {
      if (formato === "csv" && !admin.permissoes.has(P.FINANCEIRO_EXPORTAR)) falhar("permission-denied", "Sem permissão para exportar.");
      const ini = new Date(inicio);
      const fi = new Date(fim);
      if (fi.getTime() - ini.getTime() > 370 * 86_400_000 || fi < ini) falhar("invalid-argument", "Período máximo de 1 ano.");
      const docs = await adminDb.collection("pedidos")
        .where("criadoEm", ">=", Timestamp.fromDate(ini)).where("criadoEm", "<=", Timestamp.fromDate(fi))
        .orderBy("criadoEm", "desc").limit(5000).get();
      const pedidos = docs.docs.map((d) => ({ id: d.id, ...(d.data() as Pedido) }));
      const aprovados = pedidos.filter((p) => ["aprovado", "reembolsado", "estornado"].includes(p.pagamento.status));
      const porProvedor: Record<string, { pedidos: number; brutoCentavos: number; taxasCentavos: number }> = {};
      for (const p of aprovados) {
        const chave = `${p.pagamento.provedor}:${p.pagamento.metodo}`;
        porProvedor[chave] ??= { pedidos: 0, brutoCentavos: 0, taxasCentavos: 0 };
        porProvedor[chave].pedidos++;
        porProvedor[chave].brutoCentavos += p.valores.totalCentavos;
        porProvedor[chave].taxasCentavos += p.pagamento.taxaCentavos ?? 0;
      }
      const soma = (lista: typeof pedidos, f: (p: (typeof pedidos)[number]) => number) => lista.reduce((s, p) => s + f(p), 0);
      const resumo = {
        totalPedidos: pedidos.length,
        truncado: docs.size >= 5000,
        brutoCentavos: soma(aprovados, (p) => p.valores.totalCentavos),
        produtosCentavos: soma(aprovados, (p) => p.valores.subtotalCentavos),
        freteCentavos: soma(aprovados, (p) => p.valores.freteCentavos),
        descontosCentavos: soma(aprovados, (p) => p.valores.descontoCentavos),
        taxasCentavos: soma(aprovados, (p) => p.pagamento.taxaCentavos ?? 0),
        reembolsosCentavos: soma(pedidos, (p) => p.pagamento.reembolsadoCentavos ?? 0),
        pendentesCentavos: soma(pedidos.filter((p) => p.status === "aguardando_pagamento"), (p) => p.valores.totalCentavos),
        porProvedor,
      };
      const liquido = resumo.brutoCentavos - resumo.taxasCentavos - resumo.reembolsosCentavos;
      if (formato === "resumo") return { ...resumo, liquidoCentavos: liquido };
      const cabecalho = ["pedido", "data", "status", "pagamento", "provedor", "metodo", "subtotal", "desconto", "frete", "total", "taxa", "reembolsado", "uf"];
      const reais = (c: number) => (c / 100).toFixed(2).replace(".", ",");
      const linhas = pedidos.map((p) => [
        p.codigo, p.criadoEm.toDate().toISOString(), ROTULOS_STATUS_PEDIDO[p.status], p.pagamento.status, p.pagamento.provedor, p.pagamento.metodo,
        reais(p.valores.subtotalCentavos), reais(p.valores.descontoCentavos), reais(p.valores.freteCentavos), reais(p.valores.totalCentavos),
        reais(p.pagamento.taxaCentavos ?? 0), reais(p.pagamento.reembolsadoCentavos ?? 0), p.endereco?.uf ?? "",
      ].map((c) => `"${String(c).replace(/"/g, "\"\"")}"`).join(";"));
      await auditar(admin.uid, "FINANCEIRO_EXPORTADO", { tipo: "relatorio", id: `${inicio}_${fim}` }, `Exportação de ${pedidos.length} pedidos.`);
      return { csv: [cabecalho.join(";"), ...linhas].join("\n"), total: pedidos.length };
    },
  }),

  /* ===================== USUÁRIOS ADMINISTRATIVOS ===================== */

  administradoresListar: acaoAdmin({
    permissao: P.ADMINISTRADORES_VISUALIZAR,
    esquema: z.object({}),
    async executar() {
      const docs = await adminDb.collection("administradores").limit(100).get();
      return docs.docs.map((d) => {
        const a = d.data();
        return { uid: d.id, nome: a.nome ?? null, email: a.email ? mascararEmail(a.email) : null, cargo: a.cargo, status: a.status, permissoes: a.permissoes ?? [] };
      });
    },
  }),

  administradorSalvar: acaoAdmin({
    permissao: [P.ADMINISTRADORES_CRIAR, P.ADMINISTRADORES_PERMISSOES],
    somenteProprietario: true,
    limite: [10, 600],
    esquema: z.object({
      email: z.string().trim().toLowerCase().email(),
      nome: z.string().trim().min(3).max(100),
      cargo: z.string(),
      permissoes: z.array(z.string()).max(80).nullable().default(null),
      status: z.enum(["ativo", "bloqueado"]).default("ativo"),
    }),
    async executar(dados, { admin }) {
      if (!cargoPermitidoNovoFuncionario(dados.cargo)) falhar("invalid-argument", "Cargo inválido.");
      const cargo = dados.cargo as Exclude<CargoAdministrativo, "super_admin">;
      const limiteCargo = new Set(obterPermissoesCargo(cargo));
      const permissoes = (dados.permissoes ?? [...limiteCargo]).filter((p) => limiteCargo.has(p as never));
      let usuario = await adminAuth.getUserByEmail(dados.email).catch(() => null);
      let criado = false;
      if (!usuario) {
        usuario = await adminAuth.createUser({ email: dados.email, displayName: dados.nome, password: randomBytes(24).toString("base64url"), emailVerified: false });
        criado = true;
      }
      if (usuario.uid === admin.uid) falhar("failed-precondition", "O proprietário não pode alterar o próprio cargo.");
      const cliente = await adminDb.collection("clientes").doc(usuario.uid).get();
      if (cliente.exists && (cliente.data()?.totalPedidos ?? 0) > 0) falhar("failed-precondition", "Use um e-mail exclusivo para a equipe (este e-mail já é de um cliente).");
      const ref = adminDb.collection("administradores").doc(usuario.uid);
      const atual = await ref.get();
      const versao = ((atual.data()?.versaoPermissoes as number | undefined) ?? 0) + 1;
      await ref.set({
        uid: usuario.uid, nome: dados.nome, email: dados.email, cargo, permissoes, status: dados.status, versaoPermissoes: versao,
        atualizadoEm: FieldValue.serverTimestamp(), atualizadoPor: admin.uid,
        ...(atual.exists ? {} : { criadoEm: FieldValue.serverTimestamp(), criadoPor: admin.uid }),
      }, { merge: true });
      await adminAuth.setCustomUserClaims(usuario.uid, dados.status === "ativo" ? { admin: true, cargo, versaoPermissoes: versao } : {});
      await adminAuth.revokeRefreshTokens(usuario.uid);
      limparCacheAdministradores();
      await auditar(admin.uid, "ADMINISTRADOR_SALVO", { tipo: "administrador", id: usuario.uid }, `Cargo ${cargo}, status ${dados.status}.`);
      return { uid: usuario.uid, criado, mensagem: criado ? "Conta criada. Peça à pessoa para usar 'Esqueci minha senha' em /admin/login para definir a senha." : "Permissões atualizadas. A pessoa precisa entrar novamente." };
    },
  }),
};

export const adminApi = criarApiAdmin(acoesAdmin, { segredos: SEGREDOS_LOJA });
