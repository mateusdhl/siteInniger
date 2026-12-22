import { describe, expect, it } from "vitest";
import {
  compararComSite,
  extrairSlugMiess,
  interpretarCatalogoMiess,
} from "../src/servicos/conferenciaSite";

const slug = "produto-teste-pb593";
const link = `https://www.miess.com.br/${slug}/p`;

function catalogo(oferta: Record<string, unknown> = {}): string {
  return JSON.stringify([{
    productName: "Produto Teste",
    linkText: slug,
    items: [{ sellers: [{ commertialOffer: { Price: 27.06, IsAvailable: true, AvailableQuantity: 99999, ...oferta } }] }],
  }]);
}

describe("extrairSlugMiess", () => {
  it("aceita links de produto Miess", () => {
    expect(extrairSlugMiess(link)).toBe(slug);
    expect(extrairSlugMiess(`https://miess.com.br/${slug}/p/`)).toBe(slug);
  });

  it("recusa outros domínios, protocolos, credenciais, busca e caminhos fora do padrão", () => {
    expect(extrairSlugMiess(`http://www.miess.com.br/${slug}/p`)).toBeNull();
    expect(extrairSlugMiess(`https://evil.com/${slug}/p`)).toBeNull();
    expect(extrairSlugMiess(`https://www.miess.com.br.evil.com/${slug}/p`)).toBeNull();
    expect(extrairSlugMiess(`https://user:senha@www.miess.com.br/${slug}/p`)).toBeNull();
    expect(extrairSlugMiess(`https://www.miess.com.br/${slug}/p?x=1`)).toBeNull();
    expect(extrairSlugMiess("https://www.miess.com.br/categoria/c")).toBeNull();
    expect(extrairSlugMiess("não é url")).toBeNull();
  });
});

describe("interpretarCatalogoMiess", () => {
  it("extrai nome, preço em centavos e disponibilidade", () => {
    expect(interpretarCatalogoMiess(catalogo(), slug)).toEqual({ nome: "Produto Teste", precoCentavos: 2706, disponivel: true });
  });

  it("marca indisponível quando nenhuma oferta está disponível", () => {
    expect(interpretarCatalogoMiess(catalogo({ IsAvailable: false, AvailableQuantity: 0 }), slug)?.disponivel).toBe(false);
  });

  it("ignora quantidade informada e não a usa como estoque", () => {
    const r = interpretarCatalogoMiess(catalogo({ AvailableQuantity: 99999 }), slug);
    expect(r).not.toHaveProperty("quantidade");
    expect(r).not.toHaveProperty("estoque");
  });

  it("recusa resposta de outro produto ou inválida", () => {
    expect(interpretarCatalogoMiess(catalogo(), "outro-slug")).toBeNull();
    expect(interpretarCatalogoMiess("[]", slug)).toBeNull();
    expect(interpretarCatalogoMiess("não é json", slug)).toBeNull();
  });
});

describe("compararComSite", () => {
  const site = { nome: "Produto Teste", precoCentavos: 2706, disponivel: true };
  const base = { precoCentavos: 2706, precoPromocionalCentavos: null, controlaEstoque: false, estoqueDisponivel: 0 };

  it("sem divergência quando preço e disponibilidade batem", () => {
    const r = compararComSite(base, site);
    expect(r.diferencas).toEqual({ preco: false, disponibilidade: false });
  });

  it("usa o preço promocional como preço de venda", () => {
    const r = compararComSite({ ...base, precoPromocionalCentavos: 2500 }, site);
    expect(r.loja.precoVendaCentavos).toBe(2500);
    expect(r.diferencas.preco).toBe(true);
  });

  it("sinaliza quando o site ficou indisponível mas a loja segue vendendo (dropshipping)", () => {
    const r = compararComSite(base, { ...site, disponivel: false });
    expect(r.loja.disponivel).toBe(true);
    expect(r.diferencas.disponibilidade).toBe(true);
  });

  it("com estoque controlado, disponível só se houver unidades", () => {
    const comEstoque = compararComSite({ ...base, controlaEstoque: true, estoqueDisponivel: 3 }, site);
    const semEstoque = compararComSite({ ...base, controlaEstoque: true, estoqueDisponivel: 0 }, site);
    expect(comEstoque.loja.disponivel).toBe(true);
    expect(semEstoque.loja.disponivel).toBe(false);
    expect(semEstoque.diferencas.disponibilidade).toBe(true);
  });
});
