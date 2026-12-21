import { describe, expect, it } from "vitest";
import { converterCatalogoVtexMiess } from "../src/importadores/importadorMiess";

const slug = "produto-teste-ab123";
const url = `https://www.miess.com.br/${slug}/p`;

function catalogo(extra: Record<string, unknown> = {}): string {
  return JSON.stringify([{
    productId: "1",
    productName: "Produto Teste",
    brand: "Marca",
    linkText: slug,
    productReference: "AB123",
    categories: ["/Sex Shop/Energéticos/"],
    description: "<p>texto</p>",
    items: [{ ean: "7891234567895", images: [{ imageUrl: "https://miess.vteximg.com.br/a.jpg" }], sellers: [{ sellerDefault: true, commertialOffer: { Price: 27.06, AvailableQuantity: 3 } }] }],
    ...extra,
  }]);
}

describe("catálogo VTEX da Miess", () => {
  it("converte o produto em JSON-LD Product", () => {
    const r = converterCatalogoVtexMiess(catalogo(), slug, url);
    expect(r).not.toBeNull();
    const ld = JSON.parse(r!.jsonLd) as Record<string, unknown>;
    expect(ld["@type"]).toBe("Product");
    expect(ld.name).toBe("Produto Teste");
    expect(ld.sku).toBe("AB123");
    expect(ld.category).toBe("Sex Shop > Energéticos");
    expect((ld.offers as Record<string, unknown>).price).toBe("27.06");
    expect(r!.quantidadeVariacoes).toBe(1);
  });

  it("recusa resposta de outro produto ou inválida", () => {
    expect(converterCatalogoVtexMiess(catalogo({ linkText: "outro" }), slug, url)).toBeNull();
    expect(converterCatalogoVtexMiess("[]", slug, url)).toBeNull();
    expect(converterCatalogoVtexMiess("não é json", slug, url)).toBeNull();
  });

  it("não permite fechar a tag script", () => {
    const r = converterCatalogoVtexMiess(catalogo({ productName: "</script><script>x" }), slug, url);
    expect(r!.jsonLd).not.toContain("</script>");
  });
});
