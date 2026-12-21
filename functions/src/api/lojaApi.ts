import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { adminDb } from "../config/firebaseAdmin";
import { emEmulador, obterConfiguracao, SEGREDOS_LOJA } from "../config/ambiente";
import { acao, criarApi, falhar } from "../nucleo/api";
import { cpfValido, somenteDigitos } from "../dominio/texto";
import { provedoresAtivos } from "../integracoes/pagamentos/provedores";
import { avaliarCupom, calcularLinhas, consultarCep, cotarFrete, lerProdutos, ufPorCep } from "../servicos/carrinho";
import { obterConfiguracaoLoja } from "../servicos/configuracaoLoja";
import { aplicarPagamento, criarPedido, gerarCobranca } from "../servicos/pedidos";
import type { Pedido } from "../types/loja";

/* =========================================================
   API PÚBLICA DA LOJA (lojaApi)
========================================================= */

const idDoc = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const cep = z.string().transform(somenteDigitos).pipe(z.string().length(8, "CEP deve ter 8 dígitos"));

export const esquemaItens = z.array(z.object({
  produtoId: idDoc,
  variacaoId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/).nullable().default(null),
  quantidade: z.number().int().min(1).max(20),
})).min(1).max(30);

export const esquemaEndereco = z.object({
  destinatario: z.string().trim().min(3).max(100),
  cep,
  logradouro: z.string().trim().min(2).max(150),
  numero: z.string().trim().min(1).max(20),
  complemento: z.string().trim().max(80).nullable().default(null).transform((v) => v || null),
  bairro: z.string().trim().min(1).max(80),
  cidade: z.string().trim().min(2).max(80),
  uf: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
  referencia: z.string().trim().max(120).nullable().default(null).transform((v) => v || null),
});

function formasPagamento() {
  return provedoresAtivos(obterConfiguracao()).map((p) => ({
    provedor: p.id,
    nome: p.nome,
    metodos: p.metodos,
    confirmacaoAutomatica: p.confirmacaoAutomatica,
  }));
}

export const acoesLoja = {
  /** Recalcula o carrinho com preços e estoque reais; opcionalmente frete e cupom. */
  cotar: acao({
    esquema: z.object({
      itens: esquemaItens,
      cep: cep.optional(),
      cupom: z.string().trim().max(40).optional(),
    }),
    limite: [40, 60],
    async executar(dados, { usuario }) {
      const configuracaoLoja = await obterConfiguracaoLoja();
      const resultado = calcularLinhas(await lerProdutos(dados.itens.map((i) => i.produtoId)), dados.itens);
      const cupom = dados.cupom ? await avaliarCupom(dados.cupom, resultado.linhas, usuario?.uid ?? null) : null;
      const desconto = cupom?.resultado?.valido ? cupom.resultado.descontoCentavos : 0;
      let opcoesFrete = null;
      let erroFrete: string | null = null;
      if (dados.cep) {
        const uf = ufPorCep(dados.cep);
        if (!uf) erroFrete = "CEP não encontrado.";
        else {
          opcoesFrete = await cotarFrete(configuracaoLoja, { cep: dados.cep, uf }, resultado, Boolean(cupom?.resultado?.valido && cupom.resultado.freteGratis));
          if (opcoesFrete.length === 0) erroFrete = "Ainda não entregamos neste CEP. Fale com nosso atendimento.";
        }
      }
      return {
        linhas: resultado.linhas.map(({ dimensoes: _d, categoriaIds: _c, ...l }) => l),
        problemas: resultado.problemas,
        subtotalCentavos: resultado.subtotalCentavos,
        descontoCentavos: desconto,
        cupom: cupom?.resultado ?? null,
        opcoesFrete,
        erroFrete,
        pedidoMinimoCentavos: configuracaoLoja.pedidoMinimoCentavos,
        formasPagamento: formasPagamento(),
      };
    },
  }),

  consultarCep: acao({
    esquema: z.object({ cep }),
    limite: [20, 60],
    async executar({ cep: valor }) {
      const endereco = await consultarCep(valor);
      return { cep: valor, uf: endereco?.uf ?? ufPorCep(valor), cidade: endereco?.cidade ?? "", bairro: endereco?.bairro ?? "", logradouro: endereco?.logradouro ?? "" };
    },
  }),

  formasPagamento: acao({
    esquema: z.object({}),
    async executar() {
      return formasPagamento();
    },
  }),

  criarPedido: acao({
    exigeLogin: true,
    permitirAnonimo: true,
    limite: [6, 600],
    limitePersistente: true,
    esquema: z.object({
      itens: esquemaItens,
      cliente: z.object({
        nome: z.string().trim().min(3).max(100),
        email: z.string().trim().toLowerCase().email().max(160),
        telefone: z.string().transform(somenteDigitos).pipe(z.string().min(10).max(11)),
        cpf: z.string().transform(somenteDigitos).refine(cpfValido, "CPF inválido"),
      }),
      endereco: esquemaEndereco,
      freteId: z.string().max(80),
      cupom: z.string().trim().max(40).nullable().default(null),
      pagamento: z.object({ provedor: z.string().max(30), metodo: z.enum(["pix", "cartao", "boleto", "checkout"]) }),
      observacao: z.string().trim().max(500).nullable().default(null),
      chaveIdempotencia: z.string().regex(/^[A-Za-z0-9-]{16,64}$/),
      declaracoes: z.object({ maioridade: z.literal(true), termos: z.literal(true) }),
    }),
    async executar(dados, { usuario }) {
      const { declaracoes: _declaracoes, ...entrada } = dados;
      return criarPedido(entrada, usuario!);
    },
  }),

  /** Gera novamente o link/código de pagamento de um pedido pendente. */
  pagarPedido: acao({
    exigeLogin: true,
    permitirAnonimo: true,
    limite: [10, 600],
    esquema: z.object({ pedidoId: idDoc }),
    async executar({ pedidoId }, { usuario }) {
      return gerarCobranca(pedidoId, usuario!.uid);
    },
  }),

  /** Aprovação/recusa simulada — disponível somente no emulador (testes E2E). */
  simularPagamento: acao({
    exigeLogin: true,
    permitirAnonimo: true,
    esquema: z.object({ pedidoId: idDoc, status: z.enum(["aprovado", "recusado", "cancelado"]) }),
    async executar({ pedidoId, status }, { usuario }) {
      if (!emEmulador()) falhar("not-found", "Operação desconhecida.");
      const doc = await adminDb.collection("pedidos").doc(pedidoId).get();
      const pedido = doc.data() as Pedido | undefined;
      if (!pedido || pedido.usuarioId !== usuario!.uid || pedido.pagamento.provedor !== "simulado") falhar("not-found", "Pedido não encontrado.");
      return aplicarPagamento(pedidoId, {
        status,
        referenciaExterna: `sim-${pedidoId}`,
        valorCentavos: pedido.valores.totalCentavos,
        taxaCentavos: 0,
        origem: "gateway",
        responsavel: "simulador",
      });
    },
  }),

  /** Acompanhamento sem login: código do pedido + e-mail usado na compra. */
  acompanharPedido: acao({
    limite: [10, 600],
    limitePersistente: true,
    esquema: z.object({
      codigo: z.string().trim().toUpperCase().regex(/^INN-[A-Z0-9]{6,12}$/, "Código de pedido inválido"),
      email: z.string().trim().toLowerCase().email().max(160),
    }),
    async executar({ codigo, email }) {
      const doc = await adminDb.collection("pedidos").doc(codigo).get();
      const pedido = doc.data() as Pedido | undefined;
      // Mesma resposta para "não existe" e "e-mail diferente" (evita enumeração).
      if (!pedido || pedido.cliente.email.toLowerCase() !== email) falhar("not-found", "Não encontramos um pedido com esses dados.");
      return {
        codigo: pedido.codigo,
        status: pedido.status,
        statusPagamento: pedido.pagamento.status,
        criadoEm: pedido.criadoEm.toDate().toISOString(),
        itens: pedido.itens.map((i) => ({ nome: i.nome, variacaoNome: i.variacaoNome, quantidade: i.quantidade, totalCentavos: i.totalCentavos })),
        valores: pedido.valores,
        frete: { nome: pedido.frete.nome, prazoMinDias: pedido.frete.prazoMinDias, prazoMaxDias: pedido.frete.prazoMaxDias },
        envio: {
          codigoRastreio: pedido.envio.codigoRastreio,
          transportadora: pedido.envio.transportadora,
          urlRastreio: pedido.envio.urlRastreio,
          enviadoEm: pedido.envio.enviadoEm?.toDate().toISOString() ?? null,
          entregueEm: pedido.envio.entregueEm?.toDate().toISOString() ?? null,
        },
        historico: pedido.historico.map((h) => ({ status: h.status, em: h.em.toDate().toISOString() })),
      };
    },
  }),

  newsletter: acao({
    esquema: z.object({ email: z.string().trim().toLowerCase().email().max(160), consentimento: z.literal(true) }),
    limite: [3, 3600],
    limitePersistente: true,
    async executar({ email }, { ip }) {
      const id = createHash("sha256").update(email).digest("hex");
      await adminDb.collection("newsletter").doc(id).set({
        email,
        consentimentoEm: FieldValue.serverTimestamp(),
        origem: "site",
        ipHash: createHash("sha256").update(ip).digest("hex").slice(0, 16),
        ativo: true,
      }, { merge: true });
      return { inscrito: true };
    },
  }),

  avaliarProduto: acao({
    exigeLogin: true,
    limite: [5, 3600],
    limitePersistente: true,
    esquema: z.object({
      produtoId: idDoc,
      nota: z.number().int().min(1).max(5),
      titulo: z.string().trim().max(80).default(""),
      comentario: z.string().trim().min(10).max(1500),
      exibirNome: z.boolean().default(false),
    }),
    async executar(dados, { usuario }) {
      const compras = await adminDb.collection("pedidos")
        .where("usuarioId", "==", usuario!.uid)
        .where("status", "==", "entregue")
        .limit(50)
        .get();
      const comprou = compras.docs.some((d) => (d.data() as Pedido).itens.some((i) => i.produtoId === dados.produtoId));
      if (!comprou) falhar("permission-denied", "Somente quem recebeu o produto pode avaliá-lo.");
      const id = `${dados.produtoId}_${usuario!.uid}`;
      const nomeExibicao = dados.exibirNome && usuario!.nome ? `${usuario!.nome.split(" ")[0]} ${(usuario!.nome.split(" ")[1] ?? "").slice(0, 1)}.`.trim() : "Cliente verificado";
      await adminDb.collection("avaliacoes").doc(id).set({
        produtoId: dados.produtoId,
        usuarioId: usuario!.uid,
        nomeExibicao,
        nota: dados.nota,
        titulo: dados.titulo,
        comentario: dados.comentario,
        status: "pendente",
        criadoEm: FieldValue.serverTimestamp(),
      });
      return { enviada: true, moderacao: true };
    },
  }),
};

export const lojaApi = criarApi(acoesLoja, { segredos: SEGREDOS_LOJA, maxInstancias: 10 });
