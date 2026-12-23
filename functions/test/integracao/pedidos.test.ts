import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Timestamp } from "firebase-admin/firestore";
import type { CallableRequest } from "firebase-functions/v2/https";

/*
 * Fluxo transacional completo contra o emulador do Firestore:
 * catálogo → cotação → pedido → reserva → pagamento → baixa,
 * idempotência, expiração, cupom, corrida pelo último item e
 * autorização das APIs.
 */

process.env.INNIGER_PAGAMENTO_PROVEDORES = "simulado,pix_manual";
process.env.INNIGER_PIX_CHAVE = "pix@exemplo.com";
process.env.INNIGER_EMAIL_PROVEDOR = "console";
process.env.INNIGER_SUPER_ADMIN_UID = "dono";
process.env.INNIGER_APP_URL = "http://localhost:5173";

const { adminDb } = await import("../../src/config/firebaseAdmin");
const { salvarProduto, alterarPublicacao, movimentarEstoque } = await import("../../src/servicos/produtosAdmin");
const { criarPedido, aplicarPagamento, expirarReservas, cancelarPedido, atualizarStatusPedido } = await import("../../src/servicos/pedidos");
const { invalidarCacheConfiguracao } = await import("../../src/servicos/configuracaoLoja");
const { executarAcao, limparCacheAdministradores } = await import("../../src/nucleo/api");
const { acoesLoja } = await import("../../src/api/lojaApi");
const { acoesAdmin } = await import("../../src/api/adminApi");
const { acoesConta } = await import("../../src/api/contaApi");

type Produto = import("../../src/types/loja").ProdutoLoja;
type Pedido = import("../../src/types/loja").Pedido;

const cliente = { uid: "cliente-teste", anonimo: false, email: "cliente@example.com", emailVerificado: true, nome: "Cliente Teste" };
const endereco = { destinatario: "Cliente Teste", cep: "01001000", logradouro: "Praça da Sé", numero: "1", complemento: null, bairro: "Sé", cidade: "São Paulo", uf: "SP", referencia: null };
const dadosCliente = { nome: "Cliente Teste", email: "cliente@example.com", telefone: "11999999999", cpf: "52998224725" };

async function limpar() {
  const colecoes = ["produtos", "catalogo", "catalogoIndice", "pedidos", "cupons", "reservasSku", "reservasSlug", "contadoresSku", "movimentacoesEstoque", "idempotencia", "indicadores", "categorias", "publico", "configuracoes", "limitesUso", "administradores", "notificacoes", "clientes"];
  for (const nome of colecoes) {
    const docs = await adminDb.collection(nome).listDocuments();
    await Promise.all(docs.map((d) => adminDb.recursiveDelete(d)));
  }
}

async function criarProduto(sku: string, estoque: number, preco = 5000, nome = `Produto ${sku}`): Promise<string> {
  await adminDb.collection("categorias").doc("cat1").set({ nome: "Bem-estar", slug: "bem-estar", ativa: true, ordem: 1, paiId: null, codigo: "BEM" });
  const { id } = await salvarProduto(null, {
    nome, gtin: null, marca: "Marca", fabricante: null, fornecedorId: null, categoriaIds: ["cat1"], tags: ["gel"],
    descricaoCurta: "Descrição", descricaoCompleta: "Completa", caracteristicas: [], beneficios: [], modoDeUso: null, composicao: null, precaucoes: [],
    precoCentavos: preco, precoPromocionalCentavos: null, promocaoInicio: null, promocaoFim: null, custoCentavos: 2000,
    controlarEstoque: true, estoqueMinimo: 1, opcoes: [], variacoes: [],
    imagens: [{ url: "/img-hero.jpg", caminhoStorage: "produtos/x/img.jpg", alt: "" }], videos: [],
    dimensoes: { pesoGramas: 300, alturaCm: 5, larguraCm: 10, comprimentoCm: 15 },
    seoTitulo: null, seoDescricao: null, classificacaoAdulta: true, destaque: true, novidade: false,
  }, null, estoque, "admin-teste");
  await alterarPublicacao(id, "publicado", "admin-teste");
  return id;
}

async function produto(id: string): Promise<Produto> {
  return (await adminDb.collection("produtos").doc(id).get()).data() as Produto;
}

function entrada(produtoId: string, quantidade: number, extra: Record<string, unknown> = {}) {
  return {
    itens: [{ produtoId, variacaoId: null, quantidade }],
    cliente: dadosCliente, endereco, freteId: "tabela:sp", cupom: null,
    pagamento: { provedor: "simulado", metodo: "pix" as const }, observacao: null,
    chaveIdempotencia: `chave-${Math.random().toString(36).slice(2)}-${Date.now()}`, ...extra,
  };
}

function requisicao(acao: string, dados: unknown, auth: { uid: string; token: Record<string, unknown> } | null): CallableRequest<unknown> {
  return { data: { acao, dados }, auth: auth as never, rawRequest: { headers: {}, ip: "127.0.0.1" } as never, acceptsStreaming: false } as CallableRequest<unknown>;
}

beforeAll(async () => {
  expect(process.env.FIRESTORE_EMULATOR_HOST, "Execute com: npm run test:integracao").toBeTruthy();
});

beforeEach(async () => {
  await limpar();
  invalidarCacheConfiguracao();
  limparCacheAdministradores();
  await adminDb.collection("configuracoes").doc("loja").set({
    frete: {
      freteGratisAcimaCentavos: 30000, freteGratisUfs: [], diasManuseio: 1,
      faixas: [{ id: "sp", nome: "Econômico", transportadora: "Correios", ufs: ["SP"], cepInicio: null, cepFim: null, valorCentavos: 1500, pesoBaseGramas: 1000, valorKgAdicionalCentavos: 500, prazoMinDias: 2, prazoMaxDias: 5, ativo: true }],
      retirada: { ativo: false, descricao: "", prazoDias: 1 },
    },
  });
});

describe("catálogo", () => {
  it("publicação gera projeção pública sem custos e entrada no índice", async () => {
    const id = await criarProduto("SKU-A", 5);
    const publico = (await adminDb.collection("catalogo").doc(id).get()).data()!;
    expect(publico.nome).toBe("Produto SKU-A");
    expect(publico.custoCentavos).toBeUndefined();
    expect(publico.disponivel).toBe(true);
    const indice = await adminDb.collection("catalogoIndice").get();
    expect(indice.docs[0].data().itens[id]).toMatchObject({ s: "produto-sku-a", p: 5000, d: true });
    await alterarPublicacao(id, "rascunho", "admin-teste");
    expect((await adminDb.collection("catalogo").doc(id).get()).exists).toBe(false);
    expect((await adminDb.collection("catalogoIndice").get()).docs[0].data().itens[id]).toBeUndefined();
  });
  it("SKU é gerado pela categoria e não se repete", async () => {
    const a = await criarProduto("SKU-DUP", 1);
    const b = await criarProduto("SKU-DUP", 1, 5000, "Outro nome");
    expect((await produto(a)).sku).toBe("BEM-000001");
    expect((await produto(b)).sku).toBe("BEM-000002");
  });
});

describe("pedido e estoque", () => {
  it("reserva no pedido, baixa na aprovação e ignora notificação repetida", async () => {
    const id = await criarProduto("SKU-B", 5);
    const r = await criarPedido(entrada(id, 2), cliente);
    expect(r.codigo).toMatch(/^INN-/);
    let p = await produto(id);
    expect(p.estoque).toMatchObject({ fisico: 5, reservado: 2 });
    const pedido = (await adminDb.collection("pedidos").doc(r.pedidoId).get()).data() as Pedido;
    expect(pedido.valores).toEqual({ subtotalCentavos: 10000, descontoCentavos: 0, freteCentavos: 1500, totalCentavos: 11500 });
    expect(pedido.estoque.reservado).toBe(true);

    await aplicarPagamento(r.pedidoId, { status: "aprovado", referenciaExterna: "x", valorCentavos: 11500, origem: "gateway", responsavel: "t" });
    const segunda = await aplicarPagamento(r.pedidoId, { status: "aprovado", referenciaExterna: "x", valorCentavos: 11500, origem: "gateway", responsavel: "t" });
    expect(segunda.alterado).toBe(false);
    p = await produto(id);
    expect(p.estoque).toMatchObject({ fisico: 3, reservado: 0 });
    expect(p.vendas).toBe(2);
    const pago = (await adminDb.collection("pedidos").doc(r.pedidoId).get()).data() as Pedido;
    expect(pago.status).toBe("pago");
    const movimentos = await adminDb.collection("movimentacoesEstoque").where("produtoId", "==", id).get();
    expect(movimentos.docs.map((d) => d.data().tipo).sort()).toEqual(["entrada", "reserva", "venda"]);
  });

  it("valor pago menor que o total não aprova o pedido", async () => {
    const id = await criarProduto("SKU-VAL", 5);
    const r = await criarPedido(entrada(id, 1), cliente);
    await aplicarPagamento(r.pedidoId, { status: "aprovado", referenciaExterna: "x", valorCentavos: 100, origem: "gateway", responsavel: "t" });
    const pedido = (await adminDb.collection("pedidos").doc(r.pedidoId).get()).data() as Pedido;
    expect(pedido.status).toBe("aguardando_pagamento");
    expect(pedido.pagamento.status).toBe("em_analise");
  });

  it("mesma chave de idempotência não duplica o pedido", async () => {
    const id = await criarProduto("SKU-C", 5);
    const dados = entrada(id, 1);
    const [a, b] = await Promise.all([criarPedido(dados, cliente), criarPedido(dados, cliente)]);
    expect(a.pedidoId).toBe(b.pedidoId);
    expect((await produto(id)).estoque.reservado).toBe(1);
  });

  it("não vende acima do estoque em pedidos simultâneos", async () => {
    const id = await criarProduto("SKU-D", 1);
    const resultados = await Promise.allSettled([criarPedido(entrada(id, 1), cliente), criarPedido(entrada(id, 1), { ...cliente, uid: "outro" })]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await produto(id)).estoque).toMatchObject({ fisico: 1, reservado: 1 });
  });

  it("expira reservas vencidas e devolve a disponibilidade", async () => {
    const id = await criarProduto("SKU-E", 2);
    const r = await criarPedido(entrada(id, 2), cliente);
    expect((await adminDb.collection("catalogo").doc(id).get()).data()!.disponivel).toBe(false);
    await adminDb.collection("pedidos").doc(r.pedidoId).update({ "estoque.reservaExpiraEm": Timestamp.fromMillis(Date.now() - 1000) });
    expect(await expirarReservas()).toBe(1);
    const pedido = (await adminDb.collection("pedidos").doc(r.pedidoId).get()).data() as Pedido;
    expect(pedido.status).toBe("cancelado");
    expect((await produto(id)).estoque.reservado).toBe(0);
    expect((await adminDb.collection("catalogo").doc(id).get()).data()!.disponivel).toBe(true);
  });

  it("pagamento após expiração baixa o estoque se ainda houver", async () => {
    const id = await criarProduto("SKU-F", 3);
    const r = await criarPedido(entrada(id, 1), cliente);
    await adminDb.collection("pedidos").doc(r.pedidoId).update({ "estoque.reservaExpiraEm": Timestamp.fromMillis(Date.now() - 1000) });
    await expirarReservas();
    await aplicarPagamento(r.pedidoId, { status: "aprovado", referenciaExterna: "x", valorCentavos: 6500, origem: "gateway", responsavel: "t" });
    expect((await adminDb.collection("pedidos").doc(r.pedidoId).get()).data()!.status).toBe("pago");
    expect((await produto(id)).estoque).toMatchObject({ fisico: 2, reservado: 0 });
  });

  it("frete grátis acima do valor e cupom com limite por cliente", async () => {
    const id = await criarProduto("SKU-G", 10, 20000);
    await adminDb.collection("cupons").doc("BEMVINDA").set({ codigo: "BEMVINDA", descricao: "", tipo: "percentual", valor: 1000, minimoCentavos: 0, maximoDescontoCentavos: null, inicio: null, fim: null, limiteUsos: null, usos: 0, limitePorCliente: 1, categoriaIds: [], ativo: true });
    const r = await criarPedido(entrada(id, 2, { cupom: "bemvinda" }), cliente);
    const pedido = (await adminDb.collection("pedidos").doc(r.pedidoId).get()).data() as Pedido;
    expect(pedido.valores).toEqual({ subtotalCentavos: 40000, descontoCentavos: 4000, freteCentavos: 0, totalCentavos: 36000 });
    await expect(criarPedido(entrada(id, 1, { cupom: "BEMVINDA" }), cliente)).rejects.toThrow(/máximo de vezes/);
  });

  it("cancelamento pelo cliente libera reserva; status logístico segue a máquina de estados", async () => {
    const id = await criarProduto("SKU-H", 4);
    const r = await criarPedido(entrada(id, 1), cliente);
    expect((await cancelarPedido(r.pedidoId, "cliente", cliente.uid, "Desisti")).resultado).toBe("cancelado");
    expect((await produto(id)).estoque.reservado).toBe(0);
    const r2 = await criarPedido(entrada(id, 1), cliente);
    await expect(atualizarStatusPedido(r2.pedidoId, "enviado", "adm", { codigoRastreio: "AA123" })).rejects.toThrow();
    await aplicarPagamento(r2.pedidoId, { status: "aprovado", referenciaExterna: "x", valorCentavos: 6500, origem: "gateway", responsavel: "t" });
    await atualizarStatusPedido(r2.pedidoId, "em_separacao", "adm");
    await atualizarStatusPedido(r2.pedidoId, "enviado", "adm", { codigoRastreio: "AA123456789BR" });
    const enviado = (await adminDb.collection("pedidos").doc(r2.pedidoId).get()).data() as Pedido;
    expect(enviado.envio.codigoRastreio).toBe("AA123456789BR");
  });

  it("Pix direto gera copia e cola com o total do pedido", async () => {
    const id = await criarProduto("SKU-PIX", 4);
    const r = await criarPedido(entrada(id, 1, { pagamento: { provedor: "pix_manual", metodo: "pix" } }), cliente);
    expect(r.pagamento.pixCopiaECola).toContain("540565.00");
  });

  it("estoque manual: entrada, saída e ajuste respeitam reservas", async () => {
    const id = await criarProduto("SKU-I", 2);
    await criarPedido(entrada(id, 2), cliente);
    await expect(movimentarEstoque(id, null, "ajuste", 1, "Inventário", "adm")).rejects.toThrow(/reservadas/);
    expect((await movimentarEstoque(id, null, "entrada", 5, "Compra", "adm")).fisico).toBe(7);
  });
});

describe("APIs: validação e autorização no backend", () => {
  it("rejeita manipulação de preço (campo ignorado) e dados inválidos", async () => {
    const id = await criarProduto("SKU-J", 3);
    const auth = { uid: "c1", token: { email_verified: true, firebase: { sign_in_provider: "password" } } };
    const cotacao = await executarAcao(acoesLoja, requisicao("cotar", { itens: [{ produtoId: id, quantidade: 1, precoUnitarioCentavos: 1 }], cep: "01001-000" }, auth), "publico") as { subtotalCentavos: number; opcoesFrete: unknown[] };
    expect(cotacao.subtotalCentavos).toBe(5000);
    expect(cotacao.opcoesFrete).toHaveLength(1);
    await expect(executarAcao(acoesLoja, requisicao("cotar", { itens: [{ produtoId: "../x", quantidade: 1 }] }, auth), "publico")).rejects.toMatchObject({ code: "invalid-argument" });
    await expect(executarAcao(acoesLoja, requisicao("acaoInexistente", {}, auth), "publico")).rejects.toMatchObject({ code: "not-found" });
  });
  it("criar pedido exige login e declarações de maioridade/termos", async () => {
    const id = await criarProduto("SKU-K", 3);
    const dados = { ...entrada(id, 1), declaracoes: { maioridade: true, termos: true } };
    await expect(executarAcao(acoesLoja, requisicao("criarPedido", dados, null), "publico")).rejects.toMatchObject({ code: "unauthenticated" });
    await expect(executarAcao(acoesLoja, requisicao("criarPedido", { ...dados, declaracoes: { maioridade: false, termos: true } }, { uid: "a1", token: { firebase: { sign_in_provider: "anonymous" } } }), "publico")).rejects.toMatchObject({ code: "invalid-argument" });
    const ok = await executarAcao(acoesLoja, requisicao("criarPedido", dados, { uid: "a1", token: { firebase: { sign_in_provider: "anonymous" } } }), "publico") as { pedidoId: string };
    expect(ok.pedidoId).toMatch(/^INN-/);
  });
  it("área do cliente recusa visitante anônimo em ações de conta", async () => {
    await expect(executarAcao(acoesConta, requisicao("salvarPerfil", { nome: "Fulano" }, { uid: "a1", token: { firebase: { sign_in_provider: "anonymous" } } }), "publico")).rejects.toMatchObject({ code: "unauthenticated" });
  });
  it("painel: claim sem registro ativo é recusada; permissão é verificada por ação", async () => {
    const tokenOperador = { uid: "op1", token: { admin: true, cargo: "operador", email_verified: true, firebase: { sign_in_provider: "password" } } };
    await expect(executarAcao(acoesAdmin, requisicao("dashboardResumo", {}, tokenOperador), "admin")).rejects.toMatchObject({ code: "permission-denied" });
    await adminDb.collection("administradores").doc("op1").set({ status: "ativo", cargo: "operador", permissoes: ["dashboard:visualizar", "produtos:visualizar"] });
    limparCacheAdministradores();
    const resumo = await executarAcao(acoesAdmin, requisicao("dashboardResumo", { dias: 7 }, tokenOperador), "admin") as { atual: unknown };
    expect(resumo.atual).toBeNull();
    await expect(executarAcao(acoesAdmin, requisicao("cupomSalvar", { codigo: "X10", tipo: "percentual", valor: 1000 }, tokenOperador), "admin")).rejects.toMatchObject({ code: "permission-denied" });
    await expect(executarAcao(acoesAdmin, requisicao("dashboardResumo", {}, { uid: "op1", token: { ...tokenOperador.token, cargo: "gerente" } }), "admin")).rejects.toMatchObject({ code: "permission-denied" });
  });
  it("cargo de proprietário só vale para o UID configurado", async () => {
    await adminDb.collection("administradores").doc("falso").set({ status: "ativo", cargo: "super_admin", permissoes: [] });
    const falso = { uid: "falso", token: { admin: true, cargo: "super_admin", email_verified: true, firebase: { sign_in_provider: "password" } } };
    await expect(executarAcao(acoesAdmin, requisicao("dashboardResumo", {}, falso), "admin")).rejects.toMatchObject({ code: "permission-denied" });
    await adminDb.collection("administradores").doc("dono").set({ status: "ativo", cargo: "super_admin", permissoes: [] });
    const dono = { uid: "dono", token: { ...falso.token } };
    const r = await executarAcao(acoesAdmin, requisicao("dashboardResumo", {}, dono), "admin") as { atual: { pedidosPagos: number } };
    expect(r.atual.pedidosPagos).toBe(0);
  });
});
