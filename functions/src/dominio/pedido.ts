import { randomInt } from "node:crypto";
import type { StatusPagamento, StatusPedido } from "../types/loja";

/* =========================================================
   MÁQUINA DE ESTADOS DO PEDIDO
========================================================= */

export const TRANSICOES_PEDIDO: Record<StatusPedido, StatusPedido[]> = {
  aguardando_pagamento: ["pago", "cancelado"],
  pago: ["em_separacao", "enviado", "cancelado", "reembolsado"],
  em_separacao: ["enviado", "cancelado", "reembolsado"],
  enviado: ["entregue", "reembolsado"],
  entregue: ["reembolsado"],
  cancelado: [],
  reembolsado: [],
};

export function transicaoPermitida(de: StatusPedido, para: StatusPedido): boolean {
  return TRANSICOES_PEDIDO[de].includes(para);
}

export const ROTULOS_STATUS_PEDIDO: Record<StatusPedido, string> = {
  aguardando_pagamento: "Aguardando pagamento",
  pago: "Pagamento aprovado",
  em_separacao: "Em separação",
  enviado: "Enviado",
  entregue: "Entregue",
  cancelado: "Cancelado",
  reembolsado: "Reembolsado",
};

/** Estados finais do pagamento que não podem regredir. */
const ORDEM_PAGAMENTO: Record<StatusPagamento, number> = {
  pendente: 0,
  em_analise: 1,
  recusado: 2,
  expirado: 2,
  cancelado: 2,
  aprovado: 3,
  reembolsado: 4,
  estornado: 4,
};

/**
 * Evita que notificações fora de ordem façam o pagamento
 * regredir (ex.: "pendente" chegando depois de "aprovado").
 * Recusado/expirado podem evoluir para aprovado (nova tentativa).
 */
export function atualizacaoPagamentoValida(atual: StatusPagamento, novo: StatusPagamento): boolean {
  if (atual === novo) return false;
  if (atual === "aprovado") return novo === "reembolsado" || novo === "estornado";
  if (atual === "reembolsado" || atual === "estornado") return false;
  return ORDEM_PAGAMENTO[novo] >= ORDEM_PAGAMENTO[atual] || novo === "aprovado";
}

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Código legível e não sequencial (não revela volume de vendas). */
export function gerarCodigoPedido(): string {
  let codigo = "";
  for (let i = 0; i < 8; i++) codigo += ALFABETO[randomInt(ALFABETO.length)];
  return `INN-${codigo}`;
}
