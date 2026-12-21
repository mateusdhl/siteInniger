import type { MetodoPagamento, StatusPagamento } from "../../types/loja";
import type { ConfiguracaoBackend } from "../../config/ambiente";

/* =========================================================
   CONTRATO DOS PROVEDORES DE PAGAMENTO

   O checkout conversa apenas com este contrato. Trocar de
   gateway significa implementar um novo provedor, sem
   alterar pedidos, estoque ou telas.
========================================================= */

export interface PedidoParaCobranca {
  id: string;
  codigo: string;
  totalCentavos: number;
  cliente: { nome: string; email: string; cpf: string; telefone: string };
  itens: { sku: string; quantidade: number; precoUnitarioCentavos: number }[];
  freteCentavos: number;
  descontoCentavos: number;
}

export interface CobrancaCriada {
  referenciaExterna: string | null;
  urlPagamento: string | null;
  pixCopiaECola: string | null;
  expiraEm: Date | null;
  status: StatusPagamento;
}

export interface SituacaoPagamentoExterna {
  referenciaExterna: string;
  pedidoId: string | null;
  status: StatusPagamento;
  valorCentavos: number;
  taxaCentavos: number | null;
  valorLiquidoCentavos: number | null;
  metodo: MetodoPagamento | null;
  reembolsadoCentavos: number;
}

export interface ProvedorPagamento {
  id: "mercadopago" | "pix_manual" | "simulado";
  nome: string;
  metodos: MetodoPagamento[];
  /** Confirmação automática (webhook) ou manual (painel). */
  confirmacaoAutomatica: boolean;
  disponivel(config: ConfiguracaoBackend): boolean;
  criarCobranca(pedido: PedidoParaCobranca, metodo: MetodoPagamento, config: ConfiguracaoBackend): Promise<CobrancaCriada>;
  consultar?(referenciaExterna: string, config: ConfiguracaoBackend): Promise<SituacaoPagamentoExterna>;
  reembolsar?(referenciaExterna: string, valorCentavos: number | null, config: ConfiguracaoBackend): Promise<void>;
}

export class ErroProvedorPagamento extends Error {
  constructor(mensagem: string, readonly temporario = true) {
    super(mensagem);
    this.name = "ErroProvedorPagamento";
  }
}
