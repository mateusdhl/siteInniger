import type { Cupom, ProdutoLoja, VariacaoLoja } from "../types/loja";

/* =========================================================
   REGRAS DE PREÇO, DISPONIBILIDADE E CUPOM
   Funções puras: o backend é a única fonte de verdade.
========================================================= */

type DataLike = { toMillis(): number } | null;

function promocaoVigente(inicio: DataLike, fim: DataLike, agora: number): boolean {
  if (inicio && inicio.toMillis() > agora) return false;
  if (fim && fim.toMillis() < agora) return false;
  return true;
}

export interface PrecoCalculado {
  precoCentavos: number;
  precoOriginalCentavos: number | null;
}

export function precoEfetivo(
  produto: Pick<ProdutoLoja, "precoCentavos" | "precoPromocionalCentavos" | "promocaoInicio" | "promocaoFim">,
  variacao: Pick<VariacaoLoja, "precoCentavos" | "precoPromocionalCentavos"> | null,
  agora = Date.now(),
): PrecoCalculado {
  const base = variacao?.precoCentavos ?? produto.precoCentavos;
  const promocional = variacao ? (variacao.precoPromocionalCentavos ?? (variacao.precoCentavos === null ? produto.precoPromocionalCentavos : null)) : produto.precoPromocionalCentavos;
  if (
    promocional !== null && promocional > 0 && promocional < base &&
    promocaoVigente(produto.promocaoInicio, produto.promocaoFim, agora)
  ) {
    return { precoCentavos: promocional, precoOriginalCentavos: base };
  }
  return { precoCentavos: base, precoOriginalCentavos: null };
}

export function estoqueDisponivel(item: { controlar: boolean; fisico: number; reservado: number }): number {
  if (!item.controlar) return Number.MAX_SAFE_INTEGER;
  return Math.max(0, item.fisico - item.reservado);
}

/** Estoque da variação, se houver, ou do produto simples. */
export function estoqueDoItem(produto: ProdutoLoja, variacao: VariacaoLoja | null) {
  return variacao ? variacao.estoque : produto.estoque;
}

export function produtoDisponivel(produto: ProdutoLoja): boolean {
  if (produto.status !== "publicado") return false;
  const variacoesAtivas = produto.variacoes.filter((v) => v.ativo);
  if (variacoesAtivas.length > 0) return variacoesAtivas.some((v) => estoqueDisponivel(v.estoque) > 0);
  return estoqueDisponivel(produto.estoque) > 0;
}

export type MotivoCupomInvalido =
  | "inexistente"
  | "inativo"
  | "fora_do_periodo"
  | "valor_minimo"
  | "esgotado"
  | "limite_cliente"
  | "categoria";

export interface ResultadoCupom {
  valido: boolean;
  motivo: MotivoCupomInvalido | null;
  descontoCentavos: number;
  freteGratis: boolean;
}

export function aplicarCupom(
  cupom: Cupom | null,
  itens: { totalCentavos: number; categoriaIds: string[] }[],
  usosDoCliente: number,
  agora = Date.now(),
): ResultadoCupom {
  const invalido = (motivo: MotivoCupomInvalido): ResultadoCupom => ({ valido: false, motivo, descontoCentavos: 0, freteGratis: false });
  if (!cupom) return invalido("inexistente");
  if (!cupom.ativo) return invalido("inativo");
  if (!promocaoVigente(cupom.inicio, cupom.fim, agora)) return invalido("fora_do_periodo");
  if (cupom.limiteUsos !== null && cupom.usos >= cupom.limiteUsos) return invalido("esgotado");
  if (cupom.limitePorCliente !== null && usosDoCliente >= cupom.limitePorCliente) return invalido("limite_cliente");

  const elegiveis = cupom.categoriaIds.length === 0
    ? itens
    : itens.filter((i) => i.categoriaIds.some((c) => cupom.categoriaIds.includes(c)));
  if (elegiveis.length === 0) return invalido("categoria");

  const subtotal = itens.reduce((soma, i) => soma + i.totalCentavos, 0);
  if (subtotal < cupom.minimoCentavos) return invalido("valor_minimo");
  const baseDesconto = elegiveis.reduce((soma, i) => soma + i.totalCentavos, 0);

  let desconto = 0;
  if (cupom.tipo === "percentual") desconto = Math.floor((baseDesconto * cupom.valor) / 10000);
  if (cupom.tipo === "valor_fixo") desconto = cupom.valor;
  if (cupom.maximoDescontoCentavos !== null) desconto = Math.min(desconto, cupom.maximoDescontoCentavos);
  desconto = Math.max(0, Math.min(desconto, baseDesconto));

  return { valido: true, motivo: null, descontoCentavos: desconto, freteGratis: cupom.tipo === "frete_gratis" };
}

export const MENSAGENS_CUPOM: Record<MotivoCupomInvalido, string> = {
  inexistente: "Cupom não encontrado.",
  inativo: "Este cupom não está ativo.",
  fora_do_periodo: "Este cupom está fora do período de validade.",
  valor_minimo: "O pedido não atingiu o valor mínimo do cupom.",
  esgotado: "Este cupom atingiu o limite de usos.",
  limite_cliente: "Você já utilizou este cupom o número máximo de vezes.",
  categoria: "O cupom não se aplica aos produtos do carrinho.",
};
