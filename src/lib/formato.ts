/* Formatação para pt-BR. Valores monetários sempre em centavos (inteiros). */

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const data = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });
const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export const reais = (centavos: number | null | undefined): string => moeda.format((centavos ?? 0) / 100);

type DataEntrada = string | number | Date | { toDate(): Date } | { seconds: number } | null | undefined;

export function paraData(valor: DataEntrada): Date | null {
  if (!valor) return null;
  if (valor instanceof Date) return valor;
  if (typeof valor === "string" || typeof valor === "number") return new Date(valor);
  if ("toDate" in valor) return valor.toDate();
  if ("seconds" in valor) return new Date(valor.seconds * 1000);
  return null;
}

export const formatarData = (v: DataEntrada): string => { const d = paraData(v); return d ? data.format(d) : "—"; };
export const formatarDataHora = (v: DataEntrada): string => { const d = paraData(v); return d ? dataHora.format(d) : "—"; };

export const somenteDigitos = (v: string): string => v.replace(/\D/g, "");

export function mascaraCep(v: string): string {
  const d = somenteDigitos(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function mascaraCpf(v: string): string {
  const d = somenteDigitos(v).slice(0, 11);
  return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

export function mascaraTelefone(v: string): string {
  const d = somenteDigitos(v).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function cpfValido(valor: string): boolean {
  const cpf = somenteDigitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  for (const t of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < t; i++) soma += Number(cpf[i]) * (t + 1 - i);
    const digito = ((soma * 10) % 11) % 10;
    if (digito !== Number(cpf[t])) return false;
  }
  return true;
}

export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export const ROTULOS_STATUS_PEDIDO: Record<string, string> = {
  aguardando_pagamento: "Aguardando pagamento",
  pago: "Pagamento aprovado",
  em_separacao: "Em separação",
  enviado: "Enviado",
  entregue: "Entregue",
  cancelado: "Cancelado",
  reembolsado: "Reembolsado",
};

export const ROTULOS_STATUS_PAGAMENTO: Record<string, string> = {
  pendente: "Pendente",
  em_analise: "Em análise",
  aprovado: "Aprovado",
  recusado: "Recusado",
  cancelado: "Cancelado",
  expirado: "Expirado",
  reembolsado: "Reembolsado",
  estornado: "Estornado",
};
