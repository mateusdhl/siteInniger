import { httpsCallable, type HttpsCallableOptions } from "firebase/functions";
import { functions } from "../firebase";
import { ambiente } from "../config/ambiente";

/* =========================================================
   CLIENTE DAS APIS DA LOJA (Cloud Functions chamáveis)
   O backend valida tudo: preços, estoque, permissões.
========================================================= */

export type NomeApi = "lojaApi" | "contaApi" | "adminApi";

export interface CampoInvalido { campo: string; mensagem: string }

export class ErroApi extends Error {
  readonly codigo: string;
  readonly campos: CampoInvalido[];
  readonly detalhes: unknown;
  constructor(codigo: string, mensagem: string, detalhes?: unknown) {
    super(mensagem);
    this.name = "ErroApi";
    this.codigo = codigo;
    this.detalhes = detalhes;
    const campos = (detalhes as { campos?: CampoInvalido[] } | undefined)?.campos;
    this.campos = Array.isArray(campos) ? campos : [];
  }
}

const MENSAGENS_PADRAO: Record<string, string> = {
  "functions/unauthenticated": "Entre na sua conta para continuar.",
  "functions/permission-denied": "Você não tem permissão para esta ação.",
  "functions/resource-exhausted": "Muitas tentativas. Aguarde alguns instantes.",
  "functions/unavailable": "Serviço indisponível no momento. Tente novamente.",
  "functions/deadline-exceeded": "A operação demorou demais. Tente novamente.",
  "functions/internal": "Não foi possível concluir agora. Tente novamente em instantes.",
};

export async function chamar<T = unknown>(api: NomeApi, acao: string, dados: unknown = {}, opcoes?: HttpsCallableOptions): Promise<T> {
  const funcao = httpsCallable<{ acao: string; dados: unknown }, T>(functions, api, { timeout: ambiente.apiTimeoutMs, ...opcoes });
  try {
    const resposta = await funcao({ acao, dados });
    return resposta.data;
  } catch (erro) {
    const e = erro as { code?: string; message?: string; details?: unknown };
    const codigo = e.code ?? "functions/internal";
    const mensagemServidor = e.message && !/^(internal|INTERNAL)$/.test(e.message) ? e.message : null;
    throw new ErroApi(codigo, mensagemServidor ?? MENSAGENS_PADRAO[codigo] ?? "Erro inesperado.", e.details);
  }
}

export function mensagemErro(erro: unknown): string {
  if (erro instanceof ErroApi) {
    if (erro.campos.length > 0) return `${erro.message} ${erro.campos.map((c) => `${c.campo}: ${c.mensagem}`).join("; ")}`;
    return erro.message;
  }
  if (erro instanceof Error && erro.message) return erro.message;
  return "Erro inesperado.";
}

/** Chave para evitar pedidos duplicados (mesma tentativa de checkout). */
export function novaChaveIdempotencia(): string {
  return crypto.randomUUID();
}
