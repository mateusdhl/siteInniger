import { describe, expect, it } from "vitest";
import { Timestamp } from "firebase-admin/firestore";
import { crc16, gerarPixCopiaECola } from "../src/dominio/pix";
import { aplicarCupom, precoEfetivo, estoqueDisponivel } from "../src/dominio/precos";
import { aplicarFreteGratis, cotarPorTabela, valorPorPeso } from "../src/dominio/frete";
import { atualizacaoPagamentoValida, gerarCodigoPedido, transicaoPermitida } from "../src/dominio/pedido";
import { cpfValido, gerarSlug, maiorDeIdade, termosBusca, escaparHtml } from "../src/dominio/texto";
import { validarAssinaturaWebhook, mapearStatusMercadoPago } from "../src/integracoes/pagamentos/mercadoPago";
import { calcularLinhas, consolidarItens, ufPorCep } from "../src/servicos/carrinho";
import { createHmac } from "node:crypto";
import type { Cupom, FaixaFrete, ProdutoLoja, RegrasFrete } from "../src/types/loja";

function produto(parcial: Partial<ProdutoLoja> = {}): ProdutoLoja {
  return {
    versaoSchema: 2, status: "publicado", nome: "Gel X", slug: "gel-x", sku: "GEL-1", gtin: null, marca: "M", fabricante: null,
    fornecedorId: null, categoriaIds: ["cat"], tags: [], descricaoCurta: "", descricaoCompleta: "", caracteristicas: [], beneficios: [],
    modoDeUso: null, composicao: null, precaucoes: [], precoCentavos: 5000, precoPromocionalCentavos: null, promocaoInicio: null,
    promocaoFim: null, custoCentavos: 2000, estoque: { controlar: true, fisico: 10, reservado: 2, minimo: 1 }, variacoes: [], opcoes: [],
    imagens: [], dimensoes: { pesoGramas: 200, alturaCm: 5, larguraCm: 10, comprimentoCm: 15 }, seoTitulo: null, seoDescricao: null,
    classificacaoAdulta: true, destaque: false, novidade: false, vendas: 0, avaliacaoMedia: null, totalAvaliacoes: 0,
    origem: { tipo: "manual", importacaoId: null }, criadoEm: Timestamp.now(), atualizadoEm: Timestamp.now(), criadoPor: "a",
    atualizadoPor: "a", versao: 1, publicadoEm: null, ...parcial,
  };
}

describe("Pix (BR Code)", () => {
  it("calcula o CRC16 do exemplo oficial do Banco Central", () => {
    const payload = "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304";
    expect(crc16(payload)).toBe("1D3D");
  });
  it("gera copia e cola com valor, txid e CRC válido", () => {
    const codigo = gerarPixCopiaECola({ chave: "loja@exemplo.com", nomeRecebedor: "Inniger Comércio", cidadeRecebedor: "São Paulo", valorCentavos: 12345, txid: "INN-ABCD2345" });
    expect(codigo).toContain("5406123.45");
    expect(codigo).toContain("INNABCD2345");
    expect(codigo).toContain("SAO PAULO");
    expect(crc16(codigo.slice(0, -4))).toBe(codigo.slice(-4));
  });
  it("rejeita valor inválido", () => {
    expect(() => gerarPixCopiaECola({ chave: "x", nomeRecebedor: "a", cidadeRecebedor: "b", valorCentavos: 0, txid: "1" })).toThrow();
  });
});

describe("Preços e estoque", () => {
  it("usa preço promocional somente dentro do período", () => {
    const agora = Date.now();
    const p = produto({ precoPromocionalCentavos: 4000, promocaoInicio: Timestamp.fromMillis(agora - 1000), promocaoFim: Timestamp.fromMillis(agora + 1000) });
    expect(precoEfetivo(p, null, agora)).toEqual({ precoCentavos: 4000, precoOriginalCentavos: 5000 });
    expect(precoEfetivo(p, null, agora + 5000).precoCentavos).toBe(5000);
  });
  it("ignora promoção maior ou igual ao preço", () => {
    expect(precoEfetivo(produto({ precoPromocionalCentavos: 6000 }), null).precoCentavos).toBe(5000);
  });
  it("disponível = físico - reservado", () => {
    expect(estoqueDisponivel({ controlar: true, fisico: 10, reservado: 4 })).toBe(6);
    expect(estoqueDisponivel({ controlar: false, fisico: 0, reservado: 0 })).toBeGreaterThan(1e9);
  });
  it("calcula linhas, limita à disponibilidade e aponta problemas", () => {
    const mapa = new Map<string, ProdutoLoja | null>([["a", produto()], ["b", null]]);
    const r = calcularLinhas(mapa, [{ produtoId: "a", variacaoId: null, quantidade: 5 }, { produtoId: "a", variacaoId: null, quantidade: 5 }, { produtoId: "b", variacaoId: null, quantidade: 1 }]);
    expect(r.linhas).toHaveLength(1);
    expect(r.linhas[0].quantidade).toBe(8);
    expect(r.subtotalCentavos).toBe(40000);
    expect(r.problemas.map((p) => p.tipo).sort()).toEqual(["estoque_insuficiente", "removido"]);
  });
  it("exige escolha de variação quando o produto tem variações", () => {
    const p = produto({ variacoes: [{ id: "v1", sku: "V1", gtin: null, nome: "Rosa", atributos: { Cor: "Rosa" }, precoCentavos: 7000, precoPromocionalCentavos: null, custoCentavos: null, estoque: { controlar: true, fisico: 3, reservado: 0, minimo: 0 }, pesoGramas: null, ativo: true }] });
    const mapa = new Map([["a", p]]);
    expect(calcularLinhas(mapa, [{ produtoId: "a", variacaoId: null, quantidade: 1 }]).problemas[0].tipo).toBe("variacao_obrigatoria");
    const ok = calcularLinhas(mapa, [{ produtoId: "a", variacaoId: "v1", quantidade: 1 }]);
    expect(ok.linhas[0].precoUnitarioCentavos).toBe(7000);
    expect(ok.linhas[0].sku).toBe("V1");
  });
  it("consolida itens repetidos", () => {
    expect(consolidarItens([{ produtoId: "a", variacaoId: null, quantidade: 1 }, { produtoId: "a", variacaoId: null, quantidade: 2 }])).toEqual([{ produtoId: "a", variacaoId: null, quantidade: 3 }]);
  });
});

describe("Cupons", () => {
  const base: Cupom = { codigo: "BEMVINDA", descricao: "", tipo: "percentual", valor: 1000, minimoCentavos: 10000, maximoDescontoCentavos: null, inicio: null, fim: null, limiteUsos: 10, usos: 0, limitePorCliente: 1, categoriaIds: [], ativo: true };
  const itens = [{ totalCentavos: 20000, categoriaIds: ["a"] }];
  it("aplica percentual", () => expect(aplicarCupom(base, itens, 0).descontoCentavos).toBe(2000));
  it("respeita valor mínimo", () => expect(aplicarCupom(base, [{ totalCentavos: 5000, categoriaIds: [] }], 0).motivo).toBe("valor_minimo"));
  it("respeita limite global e por cliente", () => {
    expect(aplicarCupom({ ...base, usos: 10 }, itens, 0).motivo).toBe("esgotado");
    expect(aplicarCupom(base, itens, 1).motivo).toBe("limite_cliente");
  });
  it("limita valor fixo ao subtotal e ao máximo", () => {
    expect(aplicarCupom({ ...base, tipo: "valor_fixo", valor: 999999, minimoCentavos: 0 }, itens, 0).descontoCentavos).toBe(20000);
    expect(aplicarCupom({ ...base, maximoDescontoCentavos: 500 }, itens, 0).descontoCentavos).toBe(500);
  });
  it("restringe por categoria", () => expect(aplicarCupom({ ...base, categoriaIds: ["z"] }, itens, 0).motivo).toBe("categoria"));
  it("frete grátis", () => expect(aplicarCupom({ ...base, tipo: "frete_gratis" }, itens, 0)).toMatchObject({ valido: true, freteGratis: true, descontoCentavos: 0 }));
  it("fora do período", () => expect(aplicarCupom({ ...base, fim: Timestamp.fromMillis(Date.now() - 1) }, itens, 0).motivo).toBe("fora_do_periodo"));
});

describe("Frete por tabela", () => {
  const faixa: FaixaFrete = { id: "sudeste", nome: "Econômico", transportadora: "Correios", ufs: ["SP", "RJ"], cepInicio: null, cepFim: null, valorCentavos: 1990, pesoBaseGramas: 1000, valorKgAdicionalCentavos: 500, prazoMinDias: 3, prazoMaxDias: 6, ativo: true };
  const regras: RegrasFrete = { freteGratisAcimaCentavos: 20000, freteGratisUfs: [], diasManuseio: 1, faixas: [faixa, { ...faixa, id: "expresso", nome: "Expresso", valorCentavos: 3990 }], retirada: { ativo: true, descricao: "Centro", prazoDias: 1 } };
  it("cobra kg adicional", () => expect(valorPorPeso(faixa, 2500)).toBe(1990 + 2 * 500));
  it("filtra por UF e soma dias de manuseio", () => {
    const opcoes = cotarPorTabela(regras, { cep: "01001000", uf: "SP" }, 500);
    expect(opcoes.map((o) => o.id)).toEqual(["tabela:sudeste", "tabela:expresso", "retirada"]);
    expect(opcoes[0].prazoMaxDias).toBe(7);
    expect(cotarPorTabela(regras, { cep: "69000000", uf: "AM" }, 500).map((o) => o.id)).toEqual(["retirada"]);
  });
  it("zera a opção mais barata quando há frete grátis", () => {
    const opcoes = aplicarFreteGratis(cotarPorTabela(regras, { cep: "01001000", uf: "SP" }, 500), regras, 25000, "SP", false);
    expect(opcoes.find((o) => o.id === "tabela:sudeste")?.valorCentavos).toBe(0);
    expect(opcoes.find((o) => o.id === "tabela:expresso")?.valorCentavos).toBe(3990);
  });
  it("mapeia CEP para UF", () => {
    expect(ufPorCep("01001000")).toBe("SP");
    expect(ufPorCep("20040002")).toBe("RJ");
    expect(ufPorCep("70040010")).toBe("DF");
    expect(ufPorCep("90010000")).toBe("RS");
  });
});

describe("Pedido", () => {
  it("bloqueia transições inválidas", () => {
    expect(transicaoPermitida("aguardando_pagamento", "pago")).toBe(true);
    expect(transicaoPermitida("aguardando_pagamento", "enviado")).toBe(false);
    expect(transicaoPermitida("cancelado", "pago")).toBe(false);
    expect(transicaoPermitida("enviado", "entregue")).toBe(true);
  });
  it("não deixa o pagamento regredir", () => {
    expect(atualizacaoPagamentoValida("aprovado", "pendente")).toBe(false);
    expect(atualizacaoPagamentoValida("aprovado", "aprovado")).toBe(false);
    expect(atualizacaoPagamentoValida("pendente", "aprovado")).toBe(true);
    expect(atualizacaoPagamentoValida("recusado", "aprovado")).toBe(true);
    expect(atualizacaoPagamentoValida("aprovado", "reembolsado")).toBe(true);
    expect(atualizacaoPagamentoValida("reembolsado", "aprovado")).toBe(false);
  });
  it("gera códigos no formato esperado", () => {
    const codigos = new Set(Array.from({ length: 200 }, gerarCodigoPedido));
    expect(codigos.size).toBe(200);
    for (const c of codigos) expect(c).toMatch(/^INN-[A-Z2-9]{8}$/);
  });
});

describe("Mercado Pago", () => {
  const segredo = "segredo-de-teste";
  function assinar(dataId: string, requestId: string, ts: string) {
    const v1 = createHmac("sha256", segredo).update(`id:${dataId};request-id:${requestId};ts:${ts};`).digest("hex");
    return `ts=${ts},v1=${v1}`;
  }
  it("aceita assinatura válida", () => {
    const ts = String(Math.floor(Date.now() / 1000));
    expect(validarAssinaturaWebhook(segredo, assinar("123", "req-1", ts), "req-1", "123")).toBe(true);
  });
  it("rejeita assinatura adulterada, antiga ou ausente", () => {
    const ts = String(Math.floor(Date.now() / 1000));
    expect(validarAssinaturaWebhook(segredo, assinar("123", "req-1", ts), "req-1", "999")).toBe(false);
    expect(validarAssinaturaWebhook(segredo, assinar("123", "req-1", "1000"), "req-1", "123")).toBe(false);
    expect(validarAssinaturaWebhook(segredo, undefined, "req-1", "123")).toBe(false);
    expect(validarAssinaturaWebhook("outro", assinar("123", "req-1", ts), "req-1", "123")).toBe(false);
  });
  it("mapeia status", () => {
    expect(mapearStatusMercadoPago("approved")).toBe("aprovado");
    expect(mapearStatusMercadoPago("charged_back")).toBe("estornado");
    expect(mapearStatusMercadoPago("xyz")).toBe("pendente");
  });
});

describe("Texto", () => {
  it("slug, termos, CPF, idade, HTML", () => {
    expect(gerarSlug("Óleo de Massagem Morango & Champanhe")).toBe("oleo-de-massagem-morango-champanhe");
    expect(termosBusca("Óleo de Massagem", "Marca X")).toEqual(["oleo", "massagem", "marca"]);
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(maiorDeIdade("2000-01-01")).toBe(true);
    expect(maiorDeIdade(`${new Date().getFullYear() - 17}-01-01`)).toBe(false);
    expect(escaparHtml("<script>\"x\"</script>")).toBe("&lt;script&gt;&quot;x&quot;&lt;/script&gt;");
  });
});
