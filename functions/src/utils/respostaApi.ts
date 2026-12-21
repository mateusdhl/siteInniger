
import { randomUUID } from "node:crypto";

import {
  ErroValidacao,
  type DetalheValidacao,
} from "./validacao";

import type {
  ResultadoRequisicaoProtegida,
  CodigoErroRequisicao,
} from "../middlewares/requisicaoProtegida";

/* =========================================================
   STATUS HTTP
========================================================= */

export const STATUS_HTTP = Object.freeze({
  OK: 200,
  CRIADO: 201,
  SEM_CONTEUDO: 204,

  REQUISICAO_INVALIDA: 400,
  NAO_AUTENTICADO: 401,
  ACESSO_NEGADO: 403,
  NAO_ENCONTRADO: 404,
  METODO_NAO_PERMITIDO: 405,
  CONFLITO: 409,
  CONTEUDO_MUITO_GRANDE: 413,
  TIPO_CONTEUDO_INVALIDO: 415,
  LIMITE_EXCEDIDO: 429,

  ERRO_INTERNO: 500,
  SERVICO_INDISPONIVEL: 503,
} as const);

/* =========================================================
   TIPOS
========================================================= */

export type StatusHttp =
  (typeof STATUS_HTTP)[keyof typeof STATUS_HTTP];

export type StatusHttpSucesso =
  | 200
  | 201;

export type StatusHttpErro = Exclude<
  StatusHttp,
  200 | 201 | 204
>;

export type CodigoErroApi =
  | CodigoErroRequisicao
  | "DADOS_INVALIDOS"
  | "REQUISICAO_INVALIDA"
  | "RECURSO_NAO_ENCONTRADO"
  | "METODO_NAO_PERMITIDO"
  | "CONFLITO"
  | "CONTEUDO_MUITO_GRANDE"
  | "TIPO_CONTEUDO_INVALIDO"
  | "SERVICO_INDISPONIVEL"
  | "OPERACAO_NAO_PERMITIDA"
  | "ESTOQUE_INSUFICIENTE"
  | "PRODUTO_INDISPONIVEL"
  | "PAGAMENTO_RECUSADO";

/* =========================================================
   CONTRATO DA RESPOSTA HTTP
========================================================= */

export interface RespostaHttp {
  readonly headersSent: boolean;

  setHeader(
    nome: string,
    valor: string,
  ): unknown;

  status(codigo: number): RespostaHttp;

  json(conteudo: unknown): unknown;

  end(): unknown;
}

/* =========================================================
   METADADOS
========================================================= */

export interface MetadadosResposta {
  requestId: string;
  timestamp: string;
  versaoApi: string;
}

/* =========================================================
   PAGINAÇÃO
========================================================= */

export interface PaginacaoApi {
  limite: number;
  possuiMais: boolean;
  proximoCursor?: string;
}

/* =========================================================
   RESPOSTA DE SUCESSO
========================================================= */

export interface RespostaApiSucesso<T> {
  sucesso: true;

  mensagem: string;

  dados: T;

  metadados: MetadadosResposta;

  paginacao?: PaginacaoApi;
}

/* =========================================================
   RESPOSTA DE ERRO
========================================================= */

export interface RespostaApiErro {
  sucesso: false;

  erro: {
    codigo: CodigoErroApi;
    mensagem: string;
    detalhes?: DetalheValidacao[];
  };

  metadados: MetadadosResposta;
}

/* =========================================================
   RESPOSTA PADRÃO
========================================================= */

export type RespostaApi<T> =
  | RespostaApiSucesso<T>
  | RespostaApiErro;

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

export const VERSAO_API = "1.0.0";

/* =========================================================
   ERRO PERSONALIZADO DA API
========================================================= */

export class ErroApi extends Error {
  public readonly codigo: CodigoErroApi;

  public readonly statusHttp: StatusHttpErro;

  constructor(
    codigo: CodigoErroApi,
    statusHttp: StatusHttpErro,
    mensagem: string,
  ) {
    super(mensagem);

    this.name = "ErroApi";

    this.codigo = codigo;

    this.statusHttp = statusHttp;
  }
}

/* =========================================================
   IDENTIFICADOR DA REQUISIÇÃO
========================================================= */

function normalizarRequestId(
  requestId?: string,
): string {
  if (
    typeof requestId === "string" &&
    /^[a-zA-Z0-9_-]{1,128}$/.test(requestId)
  ) {
    return requestId;
  }

  return randomUUID();
}

/* =========================================================
   GERAR METADADOS
========================================================= */

function criarMetadados(
  requestId: string,
): MetadadosResposta {
  return {
    requestId,

    timestamp:
      new Date().toISOString(),

    versaoApi: VERSAO_API,
  };
}

/* =========================================================
   CABEÇALHOS DE SEGURANÇA
========================================================= */

export function aplicarCabecalhosSeguranca(
  resposta: RespostaHttp,
  requestId: string,
): void {
  if (resposta.headersSent) {
    return;
  }

  resposta.setHeader(
    "X-Content-Type-Options",
    "nosniff",
  );

  resposta.setHeader(
    "X-Frame-Options",
    "DENY",
  );

  resposta.setHeader(
    "Referrer-Policy",
    "no-referrer",
  );

  resposta.setHeader(
    "Cache-Control",
    "no-store, private",
  );

  resposta.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  );

  resposta.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );

  resposta.setHeader(
    "X-Request-Id",
    normalizarRequestId(requestId),
  );
}

/* =========================================================
   CABEÇALHOS RATE LIMIT
========================================================= */

export function aplicarCabecalhosRateLimit(
  resposta: RespostaHttp,
  limite: number,
  restantes: number,
  reiniciaEm: number,
): void {
  if (resposta.headersSent) {
    return;
  }

  if (
    !Number.isSafeInteger(limite) ||
    limite <= 0 ||
    !Number.isSafeInteger(restantes) ||
    restantes < 0 ||
    restantes > limite ||
    !Number.isSafeInteger(reiniciaEm) ||
    reiniciaEm <= 0
  ) {
    throw new Error(
      "CONFIGURACAO_RATE_LIMIT_INVALIDA",
    );
  }

  resposta.setHeader(
    "X-RateLimit-Limit",
    String(limite),
  );

  resposta.setHeader(
    "X-RateLimit-Remaining",
    String(restantes),
  );

  resposta.setHeader(
    "X-RateLimit-Reset",
    String(reiniciaEm),
  );
}

/* =========================================================
   ENVIAR RESPOSTA DE SUCESSO
========================================================= */

export function responderSucesso<T>(
  resposta: RespostaHttp,
  dados: T,
  requestId: string,
  mensagem = "Operação concluída com sucesso.",
  statusHttp: StatusHttpSucesso = STATUS_HTTP.OK,
  paginacao?: PaginacaoApi,
): void {
  if (resposta.headersSent) {
    return;
  }

  const id = normalizarRequestId(
    requestId,
  );

  aplicarCabecalhosSeguranca(
    resposta,
    id,
  );

  const conteudo: RespostaApiSucesso<T> = {
    sucesso: true,

    mensagem,

    dados,

    metadados: criarMetadados(id),

    ...(paginacao
      ? { paginacao }
      : {}),
  };

  resposta
    .status(statusHttp)
    .json(conteudo);
}

/* =========================================================
   ENVIAR RESPOSTA DE CRIAÇÃO
========================================================= */

export function responderCriado<T>(
  resposta: RespostaHttp,
  dados: T,
  requestId: string,
  mensagem = "Registro criado com sucesso.",
): void {
  responderSucesso(
    resposta,
    dados,
    requestId,
    mensagem,
    STATUS_HTTP.CRIADO,
  );
}

/* =========================================================
   ENVIAR RESPOSTA SEM CONTEÚDO
========================================================= */

export function responderSemConteudo(
  resposta: RespostaHttp,
  requestId: string,
): void {
  if (resposta.headersSent) {
    return;
  }

  aplicarCabecalhosSeguranca(
    resposta,
    normalizarRequestId(requestId),
  );

  resposta
    .status(STATUS_HTTP.SEM_CONTEUDO)
    .end();
}

/* =========================================================
   ENVIAR RESPOSTA DE ERRO
========================================================= */

export function responderErro(
  resposta: RespostaHttp,
  codigo: CodigoErroApi,
  mensagem: string,
  statusHttp: StatusHttpErro,
  requestId: string,
  detalhes?: DetalheValidacao[],
  tentarNovamenteEm?: number,
): void {
  if (resposta.headersSent) {
    return;
  }

  const id = normalizarRequestId(
    requestId,
  );

  aplicarCabecalhosSeguranca(
    resposta,
    id,
  );

  if (
    tentarNovamenteEm !== undefined &&
    Number.isSafeInteger(tentarNovamenteEm) &&
    tentarNovamenteEm > 0
  ) {
    resposta.setHeader(
      "Retry-After",
      String(tentarNovamenteEm),
    );
  }

  const erroInterno = statusHttp >= 500;

  const conteudo: RespostaApiErro = {
    sucesso: false,

    erro: {
      codigo: erroInterno
        ? statusHttp === 503
          ? "SERVICO_INDISPONIVEL"
          : "ERRO_INTERNO"
        : codigo,

      mensagem: erroInterno
        ? statusHttp === 503
          ? "Serviço temporariamente indisponível."
          : "Não foi possível concluir a operação."
        : mensagem,

      ...(!erroInterno && detalhes
        ? {
            detalhes: detalhes.slice(0, 50),
          }
        : {}),
    },

    metadados: criarMetadados(id),
  };

  resposta
    .status(statusHttp)
    .json(conteudo);
}

/* =========================================================
   RESPONDER FALHA DE SEGURANÇA
========================================================= */

export function responderFalhaProtecao(
  resposta: RespostaHttp,
  resultado: Extract<
    ResultadoRequisicaoProtegida,
    { sucesso: false }
  >,
  requestId: string,
): void {
  responderErro(
    resposta,

    resultado.codigo,

    resultado.mensagem,

    resultado.statusHttp,

    requestId,

    undefined,

    resultado.tentarNovamenteEm,
  );
}

/* =========================================================
   RESPONDER ERRO DE VALIDAÇÃO
========================================================= */

export function responderErroValidacao(
  resposta: RespostaHttp,
  erro: ErroValidacao,
  requestId: string,
): void {
  responderErro(
    resposta,

    "DADOS_INVALIDOS",

    "Verifique os dados informados.",

    STATUS_HTTP.REQUISICAO_INVALIDA,

    requestId,

    erro.detalhes,
  );
}

/* =========================================================
   TRATAMENTO CENTRALIZADO DE ERROS
========================================================= */

export function tratarErroApi(
  resposta: RespostaHttp,
  erro: unknown,
  requestId: string,
): void {
  const id = normalizarRequestId(
    requestId,
  );

  if (resposta.headersSent) {
    console.error(
      "ERRO_APOS_ENVIO_RESPOSTA",
      {
        requestId: id,
      },
    );

    return;
  }

  /* =======================================================
     ERRO DE VALIDAÇÃO
  ======================================================= */

  if (erro instanceof ErroValidacao) {
    responderErroValidacao(
      resposta,
      erro,
      id,
    );

    return;
  }

  /* =======================================================
     ERRO CONTROLADO DA API
  ======================================================= */

  if (erro instanceof ErroApi) {
    if (erro.statusHttp >= 500) {
      console.error(
        "ERRO_CONTROLADO_API",
        {
          requestId: id,
          codigo: erro.codigo,
          statusHttp: erro.statusHttp,
        },
      );
    }

    responderErro(
      resposta,
      erro.codigo,
      erro.message,
      erro.statusHttp,
      id,
    );

    return;
  }

  /* =======================================================
     ERRO INESPERADO
  ======================================================= */

  console.error(
    "ERRO_INTERNO_API",
    {
      requestId: id,
    },
  );

  responderErro(
    resposta,

    "ERRO_INTERNO",

    "Não foi possível concluir a operação.",

    STATUS_HTTP.ERRO_INTERNO,

    id,
  );
}
