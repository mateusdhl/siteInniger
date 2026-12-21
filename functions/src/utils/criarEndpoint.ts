
import { randomUUID } from "node:crypto";

import {
  onRequest,
  type Request,
} from "firebase-functions/v2/https";

import {
  protegerRequisicao,
  type OpcoesRequisicaoProtegida,
} from "../middlewares/requisicaoProtegida";

import type {
  ContextoAutenticacao,
} from "../types/autenticacao";

import {
  STATUS_HTTP,
  aplicarCabecalhosSeguranca,
  aplicarCabecalhosRateLimit,
  responderErro,
  responderSucesso,
  responderCriado,
  responderSemConteudo,
  responderFalhaProtecao,
  tratarErroApi,
  type RespostaHttp,
  type PaginacaoApi,
} from "./respostaApi";

/* =========================================================
   CONFIGURAÇÕES GERAIS
========================================================= */

const CONFIGURACAO_ENDPOINT = Object.freeze({
  regiao: "southamerica-east1",

  timeoutSegundos: 30,

  maxInstancias: 5,

  concorrencia: 20,

  tamanhoMaximoBytes: 64 * 1024,
});

/* =========================================================
   MÉTODOS HTTP
========================================================= */

export type MetodoHttp =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE";

/* =========================================================
   CONTEXTO DO ENDPOINT
========================================================= */

export interface ContextoEndpoint {
  requisicao: Request;

  requestId: string;

  autenticacao: ContextoAutenticacao;

  appId: string;

  dados: unknown;
}

/* =========================================================
   RESULTADO DA OPERAÇÃO
========================================================= */

export type ResultadoEndpoint<T> =
  | {
      status: 200 | 201;

      dados: T;

      mensagem?: string;

      paginacao?: PaginacaoApi;
    }
  | {
      status: 204;
    };

/* =========================================================
   CONFIGURAÇÃO DO ENDPOINT
========================================================= */

export interface OpcoesEndpoint<T> {
  metodo: MetodoHttp;

  protecao: OpcoesRequisicaoProtegida;

  tamanhoMaximoBytes?: number;

  executar: (
    contexto: ContextoEndpoint,
  ) => Promise<ResultadoEndpoint<T>>;
}

/* =========================================================
   OBTER ORIGENS AUTORIZADAS
========================================================= */

function obterOrigensPermitidas(): Set<string> {
  const origens = (
    process.env.INNIGER_ORIGENS_PERMITIDAS ?? ""
  )
    .split(",")
    .map((origem) => origem.trim())
    .filter((origem) => origem.length > 0);

  const permitidas = new Set<string>();

  const ambienteLocal =
    process.env.FUNCTIONS_EMULATOR === "true";

  for (const origem of origens) {
    try {
      const url = new URL(origem);

      const local =
        url.hostname === "localhost" ||
        url.hostname === "127.0.0.1";

      if (
        url.origin !== origem ||
        url.username !== "" ||
        url.password !== ""
      ) {
        continue;
      }

      if (
        url.protocol === "https:" ||
        (
          ambienteLocal &&
          local &&
          url.protocol === "http:"
        )
      ) {
        permitidas.add(url.origin);
      }
    } catch {
      continue;
    }
  }

  if (ambienteLocal) {
    permitidas.add(
      "http://localhost:5173",
    );

    permitidas.add(
      "http://127.0.0.1:5173",
    );
  }

  return permitidas;
}

/* =========================================================
   CONFIGURAR CORS
========================================================= */

function aplicarCors(
  requisicao: Request,
  resposta: RespostaHttp,
  metodo: MetodoHttp,
): boolean {
  const origem = requisicao.get("origin");

  resposta.setHeader(
    "Vary",
    "Origin",
  );

  if (!origem) {
    return true;
  }

  const origensPermitidas =
    obterOrigensPermitidas();

  if (!origensPermitidas.has(origem)) {
    return false;
  }

  resposta.setHeader(
    "Access-Control-Allow-Origin",
    origem,
  );

  resposta.setHeader(
    "Access-Control-Allow-Methods",
    `${metodo}, OPTIONS`,
  );

  resposta.setHeader(
    "Access-Control-Allow-Headers",
    [
      "Authorization",
      "Content-Type",
      "X-Firebase-AppCheck",
    ].join(", "),
  );

  resposta.setHeader(
    "Access-Control-Expose-Headers",
    [
      "X-Request-Id",
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "X-RateLimit-Reset",
      "Retry-After",
    ].join(", "),
  );

  resposta.setHeader(
    "Access-Control-Max-Age",
    "600",
  );

  return true;
}

/* =========================================================
   VALIDAR CONFIGURAÇÃO DO ENDPOINT
========================================================= */

function validarConfiguracao<T>(
  opcoes: OpcoesEndpoint<T>,
): number {
  const metodosPermitidos: readonly MetodoHttp[] = [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
  ];

  if (
    !metodosPermitidos.includes(opcoes.metodo) ||
    typeof opcoes.executar !== "function"
  ) {
    throw new Error(
      "CONFIGURACAO_ENDPOINT_INVALIDA",
    );
  }

  const tamanhoMaximo =
    opcoes.tamanhoMaximoBytes ??
    CONFIGURACAO_ENDPOINT.tamanhoMaximoBytes;

  if (
    !Number.isSafeInteger(tamanhoMaximo) ||
    tamanhoMaximo <= 0 ||
    tamanhoMaximo > 1024 * 1024
  ) {
    throw new Error(
      "LIMITE_ENDPOINT_INVALIDO",
    );
  }

  return tamanhoMaximo;
}

/* =========================================================
   CRIAR ENDPOINT PROTEGIDO
========================================================= */

export function criarEndpoint<T>(
  opcoes: OpcoesEndpoint<T>,
) {
  const tamanhoMaximo =
    validarConfiguracao(opcoes);

  return onRequest(
    {
      region:
        CONFIGURACAO_ENDPOINT.regiao,

      timeoutSeconds:
        CONFIGURACAO_ENDPOINT.timeoutSegundos,

      maxInstances:
        CONFIGURACAO_ENDPOINT.maxInstancias,

      concurrency:
        CONFIGURACAO_ENDPOINT.concorrencia,

      memory: "256MiB",

      cors: false,
    },

    async (requisicao, resposta): Promise<void> => {
      let requestId = randomUUID() as string;

      try {
        /* ===============================================
           ETAPA 01 — CABEÇALHOS DE SEGURANÇA
        =============================================== */

        aplicarCabecalhosSeguranca(
          resposta,
          requestId,
        );

        /* ===============================================
           ETAPA 02 — VALIDAR ORIGEM
        =============================================== */

        const origemPermitida = aplicarCors(
          requisicao,
          resposta,
          opcoes.metodo,
        );

        if (!origemPermitida) {
          responderErro(
            resposta,

            "OPERACAO_NAO_PERMITIDA",

            "Origem não autorizada.",

            STATUS_HTTP.ACESSO_NEGADO,

            requestId,
          );

          return;
        }

        /* ===============================================
           ETAPA 03 — PREFLIGHT CORS
        =============================================== */

        if (requisicao.method === "OPTIONS") {
          const metodoSolicitado =
            requisicao.get(
              "Access-Control-Request-Method",
            );

          if (
            metodoSolicitado &&
            metodoSolicitado !== opcoes.metodo
          ) {
            resposta.setHeader(
              "Allow",
              `${opcoes.metodo}, OPTIONS`,
            );

            responderErro(
              resposta,

              "METODO_NAO_PERMITIDO",

              "Método HTTP não permitido.",

              STATUS_HTTP.METODO_NAO_PERMITIDO,

              requestId,
            );

            return;
          }

          responderSemConteudo(
            resposta,
            requestId,
          );

          return;
        }

        /* ===============================================
           ETAPA 04 — VALIDAR MÉTODO HTTP
        =============================================== */

        if (
          requisicao.method !== opcoes.metodo
        ) {
          resposta.setHeader(
            "Allow",
            `${opcoes.metodo}, OPTIONS`,
          );

          responderErro(
            resposta,

            "METODO_NAO_PERMITIDO",

            "Método HTTP não permitido.",

            STATUS_HTTP.METODO_NAO_PERMITIDO,

            requestId,
          );

          return;
        }

        /* ===============================================
           ETAPA 05 — LIMITAR TAMANHO DOS DADOS
        =============================================== */

        const tamanhoRecebido =
          requisicao.rawBody?.length ?? 0;

        if (tamanhoRecebido > tamanhoMaximo) {
          responderErro(
            resposta,

            "CONTEUDO_MUITO_GRANDE",

            "O conteúdo excede o tamanho permitido.",

            STATUS_HTTP.CONTEUDO_MUITO_GRANDE,

            requestId,
          );

          return;
        }

        /* ===============================================
           ETAPA 06 — VALIDAR CONTENT-TYPE
        =============================================== */

        const exigeJson =
          opcoes.metodo === "POST" ||
          opcoes.metodo === "PUT" ||
          opcoes.metodo === "PATCH" ||
          tamanhoRecebido > 0;

        if (
          exigeJson &&
          !requisicao.is("application/json")
        ) {
          responderErro(
            resposta,

            "TIPO_CONTEUDO_INVALIDO",

            "Utilize application/json.",

            STATUS_HTTP.TIPO_CONTEUDO_INVALIDO,

            requestId,
          );

          return;
        }

        /* ===============================================
           ETAPA 07 — PROTEGER REQUISIÇÃO
        =============================================== */

        const protecao =
          await protegerRequisicao(
            {
              authorization:
                requisicao.get("Authorization"),

              appCheck:
                requisicao.get(
                  "X-Firebase-AppCheck",
                ),
            },

            opcoes.protecao,
          );

        if (!protecao.sucesso) {
          responderFalhaProtecao(
            resposta,
            protecao,
            requestId,
          );

          return;
        }

        /* ===============================================
           ETAPA 08 — IDENTIFICADOR DE AUDITORIA
        =============================================== */

        requestId =
          protecao.contexto.auditoria.requestId;

        aplicarCabecalhosSeguranca(
          resposta,
          requestId,
        );

        /* ===============================================
           ETAPA 09 — CABEÇALHOS RATE LIMIT
        =============================================== */

        aplicarCabecalhosRateLimit(
          resposta,

          protecao.rateLimit.limite,

          protecao.rateLimit.restantes,

          protecao.rateLimit.reiniciaEm,
        );

        /* ===============================================
           ETAPA 10 — CONTEXTO DA OPERAÇÃO
        =============================================== */

        const contexto: ContextoEndpoint = {
          requisicao,

          requestId,

          autenticacao:
            protecao.contexto,

          appId:
            protecao.appId,

          dados:
            opcoes.metodo === "GET"
              ? requisicao.query
              : requisicao.body,
        };

        /* ===============================================
           ETAPA 11 — EXECUTAR OPERAÇÃO
        =============================================== */

        const resultado =
          await opcoes.executar(contexto);

        /* ===============================================
           ETAPA 12 — ENVIAR RESPOSTA
        =============================================== */

        switch (resultado.status) {
        case 200:
          responderSucesso(
            resposta,

            resultado.dados,

            requestId,

            resultado.mensagem,

            STATUS_HTTP.OK,

            resultado.paginacao,
          );

          return;

        case 201:
          responderCriado(
            resposta,

            resultado.dados,

            requestId,

            resultado.mensagem,
          );

          return;

        case 204:
          responderSemConteudo(
            resposta,
            requestId,
          );

          return;

        default:
          throw new Error(
            "RESULTADO_ENDPOINT_INVALIDO",
          );
        }
      } catch (erro: unknown) {
        /* ===============================================
           ETAPA 13 — TRATAMENTO CENTRALIZADO
        =============================================== */

        tratarErroApi(
          resposta,
          erro,
          requestId,
        );
      }
    },
  );
}
