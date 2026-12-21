import { gerarPixCopiaECola } from "../../dominio/pix";
import type { ConfiguracaoBackend, ProvedorPagamentoId } from "../../config/ambiente";
import { emEmulador } from "../../config/ambiente";
import { provedorMercadoPago } from "./mercadoPago";
import { ErroProvedorPagamento, type ProvedorPagamento } from "./tipos";

/* =========================================================
   PIX DIRETO (sem intermediário, tarifa zero)
   O cliente paga para a chave Pix da loja; a equipe
   confirma o recebimento no painel (Pedidos > Confirmar
   pagamento). Recomendado enquanto um gateway não for
   aprovado para a categoria de produtos adultos.
========================================================= */

export const provedorPixManual: ProvedorPagamento = {
  id: "pix_manual",
  nome: "Pix",
  metodos: ["pix"],
  confirmacaoAutomatica: false,
  disponivel: (config) => config.pagamento.pixManual.chave !== null,
  async criarCobranca(pedido, _metodo, config) {
    const pix = config.pagamento.pixManual;
    if (!pix.chave) throw new ErroProvedorPagamento("Chave Pix não configurada", false);
    return {
      referenciaExterna: pedido.codigo.replace(/[^A-Z0-9]/g, ""),
      urlPagamento: null,
      pixCopiaECola: gerarPixCopiaECola({
        chave: pix.chave,
        nomeRecebedor: pix.nomeRecebedor,
        cidadeRecebedor: pix.cidadeRecebedor,
        valorCentavos: pedido.totalCentavos,
        txid: pedido.codigo,
      }),
      expiraEm: new Date(Date.now() + pix.expiracaoHoras * 3_600_000),
      status: "pendente",
    };
  },
};

/* =========================================================
   SIMULADO - somente no emulador
   Permite testar todo o fluxo (inclusive webhook) sem
   transações financeiras reais.
========================================================= */

export const provedorSimulado: ProvedorPagamento = {
  id: "simulado",
  nome: "Pagamento de teste",
  metodos: ["pix", "cartao"],
  confirmacaoAutomatica: true,
  disponivel: () => emEmulador(),
  async criarCobranca(pedido, _metodo, config) {
    if (!emEmulador()) throw new ErroProvedorPagamento("Provedor de teste bloqueado fora do emulador", false);
    return {
      referenciaExterna: `sim-${pedido.id}`,
      urlPagamento: `${config.urlLoja}/pedido/${pedido.id}?simulacao=1`,
      pixCopiaECola: null,
      expiraEm: new Date(Date.now() + config.pagamento.reservaMinutos * 60_000),
      status: "pendente",
    };
  },
};

const PROVEDORES: Record<ProvedorPagamentoId, ProvedorPagamento> = {
  mercadopago: provedorMercadoPago,
  pix_manual: provedorPixManual,
  simulado: provedorSimulado,
};

export function obterProvedorPagamento(id: string): ProvedorPagamento | null {
  return Object.prototype.hasOwnProperty.call(PROVEDORES, id) ? PROVEDORES[id as ProvedorPagamentoId] : null;
}

/** Provedores habilitados e com credenciais presentes. */
export function provedoresAtivos(config: ConfiguracaoBackend): ProvedorPagamento[] {
  return config.pagamento.provedores
    .map((id) => PROVEDORES[id])
    .filter((p) => p.disponivel(config));
}
