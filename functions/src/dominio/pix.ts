import { normalizarTexto } from "./texto";

/* =========================================================
   PIX ESTÁTICO (BR Code / EMV-QRCPS-MPM)

   Gera o "Pix copia e cola" com valor e identificador do
   pedido, sem intermediário e sem tarifa. A confirmação do
   recebimento é feita pelo administrador no painel, ao
   conferir o extrato bancário.

   Especificação: Manual de Padrões para Iniciação do Pix
   (Banco Central do Brasil).
========================================================= */

function campo(id: string, valor: string): string {
  return `${id}${valor.length.toString().padStart(2, "0")}${valor}`;
}

/** CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF). */
export function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function limpar(valor: string, maximo: number): string {
  return normalizarTexto(valor).toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, maximo).trim() || "NA";
}

export interface DadosPixEstatico {
  chave: string;
  nomeRecebedor: string;
  cidadeRecebedor: string;
  valorCentavos: number;
  /** Identificador da transação (até 25 caracteres alfanuméricos). */
  txid: string;
  descricao?: string;
}

export function gerarPixCopiaECola(dados: DadosPixEstatico): string {
  if (!dados.chave || dados.chave.length > 77) throw new Error("Chave Pix inválida.");
  if (!Number.isSafeInteger(dados.valorCentavos) || dados.valorCentavos <= 0) throw new Error("Valor Pix inválido.");
  const txid = dados.txid.replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";

  const contaRecebedor = campo("00", "br.gov.bcb.pix") +
    campo("01", dados.chave) +
    (dados.descricao ? campo("02", limpar(dados.descricao, 40)) : "");

  const payload =
    campo("00", "01") +
    campo("26", contaRecebedor) +
    campo("52", "0000") +
    campo("53", "986") +
    campo("54", (dados.valorCentavos / 100).toFixed(2)) +
    campo("58", "BR") +
    campo("59", limpar(dados.nomeRecebedor, 25)) +
    campo("60", limpar(dados.cidadeRecebedor, 15)) +
    campo("62", campo("05", txid)) +
    "6304";

  return payload + crc16(payload);
}
