import { beforeEach, describe, expect, it } from "vitest";

/*
 * SKU automático contra o emulador do Firestore:
 * código da categoria, escolha da subcategoria, sequência,
 * pulo de números ocupados, corrida entre cadastros,
 * manutenção do SKU na edição e variações.
 */

const { adminDb } = await import("../../src/config/firebaseAdmin");
const { salvarProduto, esquemaProduto } = await import("../../src/servicos/produtosAdmin");

const colecoes = ["produtos", "categorias", "reservasSku", "reservasSlug", "contadoresSku", "movimentacoesEstoque"];

async function limpar() {
  for (const nome of colecoes) {
    const docs = await adminDb.collection(nome).listDocuments();
    await Promise.all(docs.map((d) => adminDb.recursiveDelete(d)));
  }
}

async function criarCategoria(id: string, codigo: string | null, paiId: string | null = null) {
  await adminDb.collection("categorias").doc(id).set({
    nome: id, slug: id, descricao: "", paiId, ordem: 0, ativa: true, codigo,
  });
}

let contador = 0;

function entradaBase(overrides: Record<string, unknown> = {}) {
  contador++;
  return esquemaProduto.parse({
    nome: `Produto de teste ${contador}`,
    precoCentavos: 1000,
    dimensoes: { pesoGramas: 100, alturaCm: 2, larguraCm: 3, comprimentoCm: 4 },
    categoriaIds: [],
    ...overrides,
  });
}

async function cadastrar(overrides: Record<string, unknown> = {}) {
  return salvarProduto(null, entradaBase(overrides), null, 0, "admin-teste", null);
}

describe("SKU automático", () => {
  beforeEach(async () => {
    await limpar();
    await criarCategoria("bebidas", "BEB");
    await criarCategoria("energeticos", "ENE", "bebidas");
    await criarCategoria("sem-codigo", null);
  });

  it("usa a subcategoria quando selecionada", async () => {
    const r = await cadastrar({ categoriaIds: ["bebidas", "energeticos"] });
    expect(r.sku).toBe("ENE-000001");
  });

  it("usa a categoria principal quando não há subcategoria", async () => {
    const r = await cadastrar({ categoriaIds: ["bebidas"] });
    expect(r.sku).toBe("BEB-000001");
  });

  it("usa GER quando o produto não tem categoria", async () => {
    const r = await cadastrar({ categoriaIds: [] });
    expect(r.sku).toBe("GER-000001");
  });

  it("incrementa a sequência por código", async () => {
    const a = await cadastrar({ categoriaIds: ["energeticos"] });
    const b = await cadastrar({ categoriaIds: ["energeticos"] });
    const c = await cadastrar({ categoriaIds: ["bebidas"] });
    expect([a.sku, b.sku, c.sku]).toEqual(["ENE-000001", "ENE-000002", "BEB-000001"]);
    const contadorDoc = await adminDb.collection("contadoresSku").doc("ENE").get();
    expect(contadorDoc.data()?.ultimo).toBe(2);
  });

  it("pula números já reservados", async () => {
    await adminDb.collection("reservasSku").doc("ENE-000001").set({ produtoId: "outro" });
    const r = await cadastrar({ categoriaIds: ["energeticos"] });
    expect(r.sku).toBe("ENE-000002");
  });

  it("não repete SKU em cadastros simultâneos", async () => {
    const resultados = await Promise.all([1, 2, 3, 4].map(() => cadastrar({ categoriaIds: ["energeticos"] })));
    const skus = resultados.map((r) => r.sku).sort();
    expect(new Set(skus).size).toBe(4);
    expect(skus).toEqual(["ENE-000001", "ENE-000002", "ENE-000003", "ENE-000004"]);
  });

  it("recusa categoria sem código", async () => {
    await expect(cadastrar({ categoriaIds: ["sem-codigo"] })).rejects.toMatchObject({ code: "failed-precondition" });
  });

  it("mantém o SKU na edição, mesmo trocando a categoria", async () => {
    const criado = await cadastrar({ categoriaIds: ["energeticos"] });
    const editado = await salvarProduto(criado.id, entradaBase({ nome: "Outro nome de teste", categoriaIds: ["bebidas"] }), criado.versao, 0, "admin-teste", null);
    expect(editado.sku).toBe("ENE-000001");
    const doc = await adminDb.collection("produtos").doc(criado.id).get();
    expect(doc.data()?.sku).toBe("ENE-000001");
  });

  it("gera SKU das variações a partir do SKU do produto", async () => {
    const r = await cadastrar({
      categoriaIds: ["energeticos"],
      opcoes: ["Cor", "Tamanho"],
      variacoes: [
        { nome: "Azul M", atributos: { Cor: "Azul", Tamanho: "M" }, precoCentavos: null, precoPromocionalCentavos: null, custoCentavos: null, estoqueMinimo: 0, controlarEstoque: true, pesoGramas: null, ativo: true, gtin: null },
        { nome: "Rosa M", atributos: { Cor: "Rosa", Tamanho: "M" }, precoCentavos: null, precoPromocionalCentavos: null, custoCentavos: null, estoqueMinimo: 0, controlarEstoque: true, pesoGramas: null, ativo: true, gtin: null },
      ],
    });
    const doc = await adminDb.collection("produtos").doc(r.id).get();
    const skus = (doc.data()?.variacoes as { sku: string }[]).map((v) => v.sku);
    expect(skus).toEqual(["ENE-000001-AZUL-M", "ENE-000001-ROSA-M"]);
    const reservas = await adminDb.collection("reservasSku").doc("ENE-000001-ROSA-M").get();
    expect(reservas.exists).toBe(true);
  });
});
