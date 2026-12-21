
import {
  autenticarRequisicao,
} from "./autenticacao";

import {
  autorizarAdministrador,
  autorizarCliente,
} from "./autorizacao";

import {
  validarAppCheck,
} from "./appCheck";

import {
  verificarRateLimit,
  type PoliticaRateLimit,
} from "./rateLimit";

import type {
  ContextoAutenticacao,
  CodigoErroAutenticacao,
  Permissao,
} from "../types/autenticacao";

import {
  permissaoCritica,
} from "../config/permissoes";

/* =========================================================
   TIPOS DE REQUISIÇÃO
========================================================= */

export interface CabecalhosRequisicao {
  authorization: unknown;
  appCheck: unknown;
}

/* =========================================================
   CONFIGURAÇÕES DE PROTEÇÃO
========================================================= */

interface OpcoesProtecaoBase {
  politicaRateLimit: PoliticaRateLimit;

  consumirTokenAppCheck?: boolean;
}

export interface OpcoesProtecaoCliente
  extends OpcoesProtecaoBase {
  perfil: "cliente";
}

export interface OpcoesProtecaoAdministrador
  extends OpcoesProtecaoBase {
  perfil: "administrador";

  permissoes: readonly Permissao[];

  exigirAutenticacaoRecente?: boolean;
}

export type OpcoesRequisicaoProtegida =
  | OpcoesProtecaoCliente
  | OpcoesProtecaoAdministrador;

/* =========================================================
   TIPOS DE ERROS
========================================================= */

export type CodigoErroRequisicao =
  | CodigoErroAutenticacao
  | "LIMITE_REQUISICOES_EXCEDIDO";

export type StatusHttpProtegido =
  | 401
  | 403
  | 429
  | 500
  | 503;

/* =========================================================
   RESULTADO DA PROTEÇÃO
========================================================= */

export type ResultadoRequisicaoProtegida =
  | {
      sucesso: true;

      contexto: ContextoAutenticacao;

      appId: string;

      rateLimit: {
        limite: number;
        restantes: number;
        reiniciaEm: number;
      };
    }
  | {
      sucesso: false;

      codigo: CodigoErroRequisicao;

      mensagem: string;

      statusHttp: StatusHttpProtegido;

      tentarNovamenteEm?: number;
    };

/* =========================================================
   IDENTIFICAR STATUS HTTP
========================================================= */

function obterStatusHttp(
  codigo: CodigoErroRequisicao,
): StatusHttpProtegido {
  switch (codigo) {
  case "TOKEN_AUSENTE":
  case "TOKEN_INVALIDO":
  case "TOKEN_EXPIRADO":
  case "TOKEN_REVOGADO":
  case "USUARIO_NAO_ENCONTRADO":
  case "AUTENTICACAO_RECENTE_NECESSARIA":
    return 401;

  case "LIMITE_REQUISICOES_EXCEDIDO":
    return 429;

  case "ERRO_INTERNO":
    return 500;

  default:
    return 403;
  }
}

/* =========================================================
   PADRONIZAR RESPOSTA DE ERRO
========================================================= */

function negarRequisicao(
  codigo: CodigoErroRequisicao,
  mensagem: string,
  tentarNovamenteEm?: number,
  statusHttp?: StatusHttpProtegido,
): ResultadoRequisicaoProtegida {
  return {
    sucesso: false,

    codigo,

    mensagem,

    statusHttp:
      statusHttp ?? obterStatusHttp(codigo),

    ...(tentarNovamenteEm !== undefined
      ? {
          tentarNovamenteEm,
        }
      : {}),
  };
}

/* =========================================================
   IDENTIFICAR POLÍTICA DE SEGURANÇA
========================================================= */

function obterPoliticaRateLimit(
  opcoes: OpcoesRequisicaoProtegida,
): PoliticaRateLimit {
  if (opcoes.perfil === "administrador") {
    const operacaoCritica =
      opcoes.permissoes.some(
        permissaoCritica,
      );

    if (operacaoCritica) {
      if (
        opcoes.politicaRateLimit === "pagamento" ||
        opcoes.politicaRateLimit === "exportacao"
      ) {
        return opcoes.politicaRateLimit;
      }

      return "operacaoCritica";
    }
  }

  return opcoes.politicaRateLimit;
}

/* =========================================================
   PROTEGER REQUISIÇÃO
========================================================= */

export async function protegerRequisicao(
  cabecalhos: CabecalhosRequisicao,
  opcoes: OpcoesRequisicaoProtegida,
): Promise<ResultadoRequisicaoProtegida> {
  try {
    /* =====================================================
       ETAPA 01 — AUTENTICAÇÃO
    ===================================================== */

    const autenticacao =
      await autenticarRequisicao(
        cabecalhos.authorization,
      );

    if (!autenticacao.sucesso) {
      return negarRequisicao(
        autenticacao.codigo,
        autenticacao.mensagem,
      );
    }

    /* =====================================================
       ETAPA 02 — APP CHECK
    ===================================================== */

    const appCheck =
      await validarAppCheck(
        autenticacao.contexto,

        cabecalhos.appCheck,

        {
          consumirToken:
            opcoes.consumirTokenAppCheck === true,
        },
      );

    if (!appCheck.sucesso) {
      return negarRequisicao(
        appCheck.codigo,
        appCheck.mensagem,
      );
    }

    const contexto = appCheck.contexto;

    /* =====================================================
       ETAPA 03 — RATE LIMIT
    ===================================================== */

    const politica =
      obterPoliticaRateLimit(opcoes);

    const rateLimit =
      await verificarRateLimit(
        contexto,
        politica,
      );

    if (!rateLimit.sucesso) {
      return negarRequisicao(
        rateLimit.codigo,

        rateLimit.mensagem,

        rateLimit.tentarNovamenteEm,

        rateLimit.codigo === "ERRO_INTERNO"
          ? 503
          : 429,
      );
    }

    /* =====================================================
       ETAPA 04 — AUTORIZAÇÃO
    ===================================================== */

    switch (opcoes.perfil) {
    case "administrador": {
      const autorizacao =
        await autorizarAdministrador(
          contexto,
          {
            permissoes: opcoes.permissoes,

            modo: "todas",

            exigirAppCheck: true,

            exigirAutenticacaoRecente:
              opcoes.exigirAutenticacaoRecente === true,
          },
        );

      if (!autorizacao.sucesso) {
        return negarRequisicao(
          autorizacao.codigo,
          autorizacao.mensagem,
        );
      }

      break;
    }

    case "cliente": {
      const autorizacao =
        await autorizarCliente(
          contexto,
        );

      if (!autorizacao.sucesso) {
        return negarRequisicao(
          autorizacao.codigo,
          autorizacao.mensagem,
        );
      }

      break;
    }

    default:
      return negarRequisicao(
        "ERRO_INTERNO",
        "Configuração de segurança inválida.",
      );
    }

    /* =====================================================
       ETAPA 05 — REQUISIÇÃO AUTORIZADA
    ===================================================== */

    return {
      sucesso: true,

      contexto,

      appId: appCheck.appId,

      rateLimit: {
        limite: rateLimit.limite,

        restantes: rateLimit.restantes,

        reiniciaEm: rateLimit.reiniciaEm,
      },
    };
  } catch {
    /* =====================================================
       FALHA INESPERADA — NEGAR POR SEGURANÇA
    ===================================================== */

    console.error(
      "FALHA_REQUISICAO_PROTEGIDA",
    );

    return negarRequisicao(
      "ERRO_INTERNO",
      "Não foi possível processar a requisição.",
    );
  }
}

