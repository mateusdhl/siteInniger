import { createHmac, timingSafeEqual } from "node:crypto";
import type { MetodoPagamento, StatusPagamento } from "../../types/loja";
import {
  ErroProvedorPagamento,
  type ProvedorPagamento,
  type SituacaoPagamentoExterna,
} from "./tipos";

/* =========================================================
   MERCADO PAGO - CHECKOUT PRO

   - O cliente é redirecionado ao ambiente do Mercado Pago
     (Pix, cartão, boleto). Dados de cartão NUNCA passam
     pela Inniger.
   - A confirmação vem por webhook (assinatura HMAC
     validada) e o status é sempre consultado na API do
     Mercado Pago antes de qualquer alteração.
   - Sem mensalidade; tarifa por transação.
   Documentação: https://www.mercadopago.com.br/developers
========================================================= */

const API = "https://api.mercadopago.com";

async function chamar<T>(caminho: string, token: string, init: RequestInit & { idempotencia?: string } = {}): Promise<T> {
  const controlador = new AbortController();
  const timer = setTimeout(() => controlador.abort(), 10_000);
  try {
    const resposta = await fetch(`${API}${caminho}`, {
      ...init,
      signal: controlador.signal,
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init.idempotencia ? { "X-Idempotency-Key": init.idempotencia } : {}),
      },
    });
    const corpo = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      throw new ErroProvedorPagamento(`Mercado Pago respondeu ${resposta.status}`, resposta.status >= 500 || resposta.status === 429);
    }
    return corpo as T;
  } catch (erro) {
    if (erro instanceof ErroProvedorPagamento) throw erro;
    throw new ErroProvedorPagamento("Falha de comunicação com o Mercado Pago");
  } finally {
    clearTimeout(timer);
  }
}

export function mapearStatusMercadoPago(status: string): StatusPagamento {
  switch (status) {
  case "approved": return "aprovado";
  case "authorized":
  case "in_process":
  case "in_mediation": return "em_analise";
  case "rejected": return "recusado";
  case "cancelled": return "cancelado";
  case "refunded": return "reembolsado";
  case "charged_back": return "estornado";
  default: return "pendente";
  }
}

function mapearMetodo(tipo: string | undefined): MetodoPagamento | null {
  if (tipo === "bank_transfer" || tipo === "pix") return "pix";
  if (tipo === "credit_card" || tipo === "debit_card" || tipo === "prepaid_card") return "cartao";
  if (tipo === "ticket") return "boleto";
  return null;
}

/**
 * Valida o cabeçalho `x-signature` das notificações.
 * Manifesto: id:{data.id};request-id:{x-request-id};ts:{ts};
 */
export function validarAssinaturaWebhook(
  segredo: string,
  assinatura: string | undefined,
  requestId: string | undefined,
  dataId: string,
  toleranciaSegundos = 600,
  agoraMs = Date.now(),
): boolean {
  if (!assinatura || !segredo) return false;
  const partes = Object.fromEntries(
    assinatura.split(",").map((p) => p.split("=").map((v) => v.trim()) as [string, string]),
  );
  const ts = partes.ts;
  const v1 = partes.v1;
  if (!ts || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return false;
  const tsNumero = Number(ts);
  const tsMs = tsNumero > 1e12 ? tsNumero : tsNumero * 1000;
  if (!Number.isFinite(tsMs) || Math.abs(agoraMs - tsMs) > toleranciaSegundos * 1000) return false;
  let manifesto = `id:${dataId.toLowerCase()};`;
  if (requestId) manifesto += `request-id:${requestId};`;
  manifesto += `ts:${ts};`;
  const esperado = createHmac("sha256", segredo).update(manifesto).digest("hex");
  return timingSafeEqual(Buffer.from(esperado, "hex"), Buffer.from(v1.toLowerCase(), "hex"));
}

interface PagamentoMP {
  id: number;
  status: string;
  external_reference?: string;
  transaction_amount: number;
  transaction_amount_refunded?: number;
  payment_type_id?: string;
  fee_details?: { amount: number }[];
  transaction_details?: { net_received_amount?: number };
}

export const provedorMercadoPago: ProvedorPagamento = {
  id: "mercadopago",
  nome: "Mercado Pago",
  metodos: ["checkout"],
  confirmacaoAutomatica: true,

  disponivel: (config) => config.pagamento.mercadoPago.accessToken !== null,

  async criarCobranca(pedido, _metodo, config) {
    const token = config.pagamento.mercadoPago.accessToken;
    if (!token) throw new ErroProvedorPagamento("Mercado Pago não configurado", false);
    const expira = new Date(Date.now() + config.pagamento.reservaMinutos * 60_000);
    const [nome, ...sobrenome] = pedido.cliente.nome.split(" ");
    const preferencia = await chamar<{ id: string; init_point: string }>("/checkout/preferences", token, {
      method: "POST",
      idempotencia: `pref-${pedido.id}-${pedido.totalCentavos}`,
      body: JSON.stringify({
        // Descrição neutra: protege a privacidade do cliente na fatura e no app do banco.
        items: [{
          id: pedido.codigo,
          title: `Pedido ${pedido.codigo}`,
          quantity: 1,
          currency_id: "BRL",
          unit_price: pedido.totalCentavos / 100,
        }],
        payer: {
          name: nome,
          surname: sobrenome.join(" ") || undefined,
          email: pedido.cliente.email,
          identification: pedido.cliente.cpf ? { type: "CPF", number: pedido.cliente.cpf } : undefined,
        },
        external_reference: pedido.id,
        statement_descriptor: config.pagamento.mercadoPago.nomeFatura,
        notification_url: `${config.urlFuncoes}/webhookMercadoPago`,
        back_urls: {
          success: `${config.urlLoja}/pedido/${pedido.id}?retorno=sucesso`,
          pending: `${config.urlLoja}/pedido/${pedido.id}?retorno=pendente`,
          failure: `${config.urlLoja}/pedido/${pedido.id}?retorno=falha`,
        },
        auto_return: "approved",
        binary_mode: false,
        expires: true,
        expiration_date_to: expira.toISOString(),
        date_of_expiration: expira.toISOString(),
        payment_methods: { installments: 6 },
        metadata: { pedido_codigo: pedido.codigo },
      }),
    });
    return {
      referenciaExterna: preferencia.id,
      urlPagamento: preferencia.init_point,
      pixCopiaECola: null,
      expiraEm: expira,
      status: "pendente",
    };
  },

  async consultar(referenciaExterna, config): Promise<SituacaoPagamentoExterna> {
    const token = config.pagamento.mercadoPago.accessToken;
    if (!token) throw new ErroProvedorPagamento("Mercado Pago não configurado", false);
    if (!/^\d{1,20}$/.test(referenciaExterna)) throw new ErroProvedorPagamento("Identificador inválido", false);
    const pagamento = await chamar<PagamentoMP>(`/v1/payments/${referenciaExterna}`, token);
    const taxa = (pagamento.fee_details ?? []).reduce((s, f) => s + Math.round(f.amount * 100), 0);
    const liquido = pagamento.transaction_details?.net_received_amount;
    return {
      referenciaExterna: String(pagamento.id),
      pedidoId: pagamento.external_reference ?? null,
      status: mapearStatusMercadoPago(pagamento.status),
      valorCentavos: Math.round(pagamento.transaction_amount * 100),
      taxaCentavos: taxa || null,
      valorLiquidoCentavos: liquido !== undefined ? Math.round(liquido * 100) : null,
      metodo: mapearMetodo(pagamento.payment_type_id),
      reembolsadoCentavos: Math.round((pagamento.transaction_amount_refunded ?? 0) * 100),
    };
  },

  async reembolsar(referenciaExterna, valorCentavos, config) {
    const token = config.pagamento.mercadoPago.accessToken;
    if (!token) throw new ErroProvedorPagamento("Mercado Pago não configurado", false);
    await chamar(`/v1/payments/${referenciaExterna}/refunds`, token, {
      method: "POST",
      idempotencia: `refund-${referenciaExterna}-${valorCentavos ?? "total"}`,
      body: JSON.stringify(valorCentavos ? { amount: valorCentavos / 100 } : {}),
    });
  },
};
