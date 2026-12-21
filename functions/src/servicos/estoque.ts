import { FieldValue, type DocumentReference, type Transaction } from "firebase-admin/firestore";
import { adminDb } from "../config/firebaseAdmin";
import { estoqueDisponivel, produtoDisponivel } from "../dominio/precos";
import type { EstoqueItem, ProdutoLoja } from "../types/loja";

/* =========================================================
   ESTOQUE

   Modelo por item (produto simples ou variação):
     fisico    = unidades na prateleira
     reservado = unidades presas a pedidos aguardando pagamento
     disponível = fisico - reservado

   Fluxo:
     pedido criado      → reservado += q
     pagamento aprovado → fisico -= q; reservado -= q  (baixa)
     expirado/cancelado → reservado -= q               (liberação)
   Toda alteração gera um registro em `movimentacoesEstoque`.
========================================================= */

export type TipoMovimentacao = "entrada" | "saida" | "ajuste" | "reserva" | "liberacao" | "venda" | "devolucao";

export interface AjusteEstoque {
  produtoId: string;
  variacaoId: string | null;
  deltaFisico: number;
  deltaReservado: number;
  tipo: TipoMovimentacao;
  motivo: string;
  pedidoId?: string | null;
}

export class ErroEstoque extends Error {
  constructor(readonly produtoId: string, readonly variacaoId: string | null, readonly disponivel: number) {
    super("Estoque insuficiente");
    this.name = "ErroEstoque";
  }
}

function aplicarEmItem(item: EstoqueItem, ajuste: AjusteEstoque, validarDisponibilidade: boolean): EstoqueItem {
  const novo = { ...item, fisico: item.fisico + ajuste.deltaFisico, reservado: item.reservado + ajuste.deltaReservado };
  if (novo.reservado < 0) novo.reservado = 0;
  if (item.controlar && validarDisponibilidade && (ajuste.deltaReservado > 0 || ajuste.deltaFisico < 0)) {
    if (novo.fisico < 0 || novo.fisico - novo.reservado < 0) {
      throw new ErroEstoque(ajuste.produtoId, ajuste.variacaoId, estoqueDisponivel(item));
    }
  }
  if (novo.fisico < 0) novo.fisico = 0;
  return novo;
}

/**
 * Aplica os ajustes nos produtos (já lidos na mesma transação),
 * grava os documentos e as movimentações.
 * Retorna os IDs cujo status de disponibilidade mudou.
 */
export function aplicarAjustes(
  t: Transaction,
  produtos: Map<string, ProdutoLoja | null>,
  ajustes: AjusteEstoque[],
  responsavel: string,
  opcoes: { validarDisponibilidade?: boolean; contarVendas?: boolean } = {},
): string[] {
  const validar = opcoes.validarDisponibilidade ?? true;
  const alterados = new Map<string, ProdutoLoja>();
  const mudouDisponibilidade: string[] = [];

  for (const ajuste of ajustes) {
    const original = alterados.get(ajuste.produtoId) ?? produtos.get(ajuste.produtoId);
    if (!original) continue;
    const produto: ProdutoLoja = alterados.get(ajuste.produtoId) ?? { ...original, variacoes: original.variacoes.map((v) => ({ ...v })) };
    let saldoApos: number;
    if (ajuste.variacaoId) {
      const variacao = produto.variacoes.find((v) => v.id === ajuste.variacaoId);
      if (!variacao) continue;
      variacao.estoque = aplicarEmItem(variacao.estoque, ajuste, validar);
      saldoApos = variacao.estoque.fisico;
    } else {
      produto.estoque = aplicarEmItem(produto.estoque, ajuste, validar);
      saldoApos = produto.estoque.fisico;
    }
    if (opcoes.contarVendas && ajuste.tipo === "venda") produto.vendas = (produto.vendas ?? 0) - ajuste.deltaFisico;
    alterados.set(ajuste.produtoId, produto);

    t.create(adminDb.collection("movimentacoesEstoque").doc(), {
      produtoId: ajuste.produtoId,
      variacaoId: ajuste.variacaoId,
      tipo: ajuste.tipo,
      deltaFisico: ajuste.deltaFisico,
      deltaReservado: ajuste.deltaReservado,
      saldoFisicoApos: saldoApos,
      motivo: ajuste.motivo.slice(0, 300),
      pedidoId: ajuste.pedidoId ?? null,
      responsavel,
      criadoEm: FieldValue.serverTimestamp(),
    });
  }

  for (const [id, produto] of alterados) {
    const anterior = produtos.get(id);
    if (anterior && produtoDisponivel(anterior) !== produtoDisponivel(produto)) mudouDisponibilidade.push(id);
    const ref: DocumentReference = adminDb.collection("produtos").doc(id);
    t.update(ref, { estoque: produto.estoque, variacoes: produto.variacoes, vendas: produto.vendas ?? 0, alertaEstoque: calcularAlertaEstoque(produto), atualizadoEm: FieldValue.serverTimestamp() });
    produtos.set(id, produto);
  }
  return mudouDisponibilidade;
}

/** Verifica, sem gravar nada, se há estoque disponível para todos os itens. */
export function haEstoqueParaItens(
  produtos: Map<string, ProdutoLoja | null>,
  itens: { produtoId: string; variacaoId: string | null; quantidade: number }[],
): boolean {
  const necessidade = new Map<string, number>();
  for (const i of itens) {
    const chave = `${i.produtoId}|${i.variacaoId ?? ""}`;
    necessidade.set(chave, (necessidade.get(chave) ?? 0) + i.quantidade);
  }
  for (const [chave, quantidade] of necessidade) {
    const [produtoId, variacaoId] = chave.split("|");
    const produto = produtos.get(produtoId);
    if (!produto) return false;
    const item = variacaoId ? produto.variacoes.find((v) => v.id === variacaoId)?.estoque : produto.estoque;
    if (!item) return false;
    if (estoqueDisponivel(item) < quantidade) return false;
  }
  return true;
}

/** Sinaliza produtos com algum item controlado no mínimo ou abaixo dele. */
export function calcularAlertaEstoque(produto: Pick<ProdutoLoja, "estoque" | "variacoes">): boolean {
  const ativas = produto.variacoes.filter((v) => v.ativo);
  const itens = ativas.length > 0 ? ativas.map((v) => v.estoque) : [produto.estoque];
  return itens.some((i) => i.controlar && i.fisico - i.reservado <= i.minimo);
}

export function ajustesDoPedido(
  itens: { produtoId: string; variacaoId: string | null; quantidade: number }[],
  operacao: "reserva" | "liberacao" | "venda" | "venda_sem_reserva" | "devolucao",
  pedidoId: string,
): AjusteEstoque[] {
  return itens.map((i) => {
    const base = { produtoId: i.produtoId, variacaoId: i.variacaoId, pedidoId };
    switch (operacao) {
    case "reserva": return { ...base, deltaFisico: 0, deltaReservado: i.quantidade, tipo: "reserva", motivo: "Reserva do pedido" };
    case "liberacao": return { ...base, deltaFisico: 0, deltaReservado: -i.quantidade, tipo: "liberacao", motivo: "Reserva liberada" };
    case "venda": return { ...base, deltaFisico: -i.quantidade, deltaReservado: -i.quantidade, tipo: "venda", motivo: "Baixa por pagamento aprovado" };
    case "venda_sem_reserva": return { ...base, deltaFisico: -i.quantidade, deltaReservado: 0, tipo: "venda", motivo: "Baixa por pagamento aprovado após expiração da reserva" };
    case "devolucao": return { ...base, deltaFisico: i.quantidade, deltaReservado: 0, tipo: "devolucao", motivo: "Retorno ao estoque (cancelamento/reembolso)" };
    }
  });
}
