import { describe, expect, it } from "vitest";
import {
  codigoCategoriaValido,
  escolherCategoriaParaSku,
  formatarSku,
  gerarCodigoCategoria,
  gerarSkuVariacao,
} from "../src/dominio/sku";

describe("código de categoria", () => {
  it("usa as três primeiras letras sem acento", () => {
    expect(gerarCodigoCategoria("Energéticos", new Set())).toBe("ENE");
    expect(gerarCodigoCategoria("Lubrificantes", new Set())).toBe("LUB");
  });

  it("evita códigos ocupados", () => {
    expect(gerarCodigoCategoria("Energéticos", new Set(["ENE"]))).toBe("NRG");
  });

  it("nunca gera GER, reservado para produtos sem categoria", () => {
    expect(gerarCodigoCategoria("Geral", new Set())).toBe("GRL");
    expect(gerarCodigoCategoria("Geral", new Set(["GRL"]))).toBe("ERA");
    expect(codigoCategoriaValido("GER")).toBe(false);
  });

  it("retorna null quando não há letras suficientes", () => {
    expect(gerarCodigoCategoria("1 2", new Set())).toBeNull();
  });
});

describe("escolha da categoria do SKU", () => {
  const categorias = [
    { id: "bebidas", paiId: null },
    { id: "energeticos", paiId: "bebidas" },
    { id: "sem-acucar", paiId: "energeticos" },
  ];

  it("prefere a primeira subcategoria selecionada", () => {
    expect(escolherCategoriaParaSku(categorias, ["bebidas", "energeticos"])).toBe("energeticos");
  });

  it("usa a primeira categoria quando não há subcategoria", () => {
    expect(escolherCategoriaParaSku(categorias, ["bebidas"])).toBe("bebidas");
  });

  it("retorna null sem categorias válidas", () => {
    expect(escolherCategoriaParaSku(categorias, [])).toBeNull();
    expect(escolherCategoriaParaSku(categorias, ["inexistente"])).toBeNull();
  });
});

describe("formato do SKU", () => {
  it("gera CÓDIGO-000001", () => {
    expect(formatarSku("ENE", 1)).toBe("ENE-000001");
    expect(formatarSku("ENE", 123456)).toBe("ENE-123456");
  });

  it("recusa números fora do intervalo", () => {
    expect(() => formatarSku("ENE", 0)).toThrow();
    expect(() => formatarSku("ENE", 1000000)).toThrow();
    expect(() => formatarSku("ENE", 1.5)).toThrow();
  });
});

describe("SKU de variações", () => {
  it("combina o SKU do produto com os atributos", () => {
    expect(gerarSkuVariacao("ENE-000001", { cor: "Azul claro", tamanho: "M" }, new Set())).toBe("ENE-000001-AZULCLARO-M");
  });

  it("acrescenta sufixo quando já existe", () => {
    const ocupados = new Set(["ENE-000001-M"]);
    expect(gerarSkuVariacao("ENE-000001", { tamanho: "M" }, ocupados)).toBe("ENE-000001-M-2");
  });

  it("gera SKU para variação sem atributos", () => {
    expect(gerarSkuVariacao("ENE-000001", {}, new Set())).toBe("ENE-000001-1");
  });
});
