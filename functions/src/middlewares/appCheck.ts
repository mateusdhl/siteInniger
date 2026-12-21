
import { adminAppCheck } from "../config/firebaseAdmin";

import {
  registrarAuditoria,
} from "../services/auditoriaService";

import type {
  ContextoAutenticacao,
  CodigoErroAutenticacao,
} from "../types/autenticacao";

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const CONFIGURACAO_APP_CHECK = Object.freeze({
  tamanhoMaximoToken: 16384,

  projetoLocal: "demo-inniger",

  authEmulator: "127.0.0.1:9099",

  firestoreEmulator: "127.0.0.1:8080",

  appIdSimulado: "inniger-app-check-local",

  tokenSimulado: "inniger-local-app-check",
});

/* =========================================================
   TIPOS
========================================================= */

export interface OpcoesAppCheck {
  consumirToken?: boolean;
}

export type ResultadoAppCheck =
  | {
      sucesso: true;
      contexto: ContextoAutenticacao;
      appId: string;
    }
  | {
      sucesso: false;
      codigo: CodigoErroAutenticacao;
      mensagem: string;
    };

/* =========================================================
   VERIFICAR PROJETO FIREBASE
========================================================= */

function projetoFirebaseLocalValido(): boolean {
  try {
    const configuracao = JSON.parse(
      process.env.FIREBASE_CONFIG ?? "{}",
    ) as {
      projectId?: string;
    };

    return (
      configuracao.projectId ===
      CONFIGURACAO_APP_CHECK.projetoLocal
    );
  } catch {
    return false;
  }
}

/* =========================================================
   VERIFICAR AMBIENTE LOCAL

   A simulação depende exclusivamente de configurações
   controladas pelo servidor.

   K_SERVICE e K_REVISION também podem ser definidos
   pelo Functions Emulator. Portanto, sua presença
   isolada não identifica um ambiente de produção.
========================================================= */

function simulacaoLocalPermitida(): boolean {
  const ambiente = process.env;

  /* =======================================================
     EXIGIR EXECUÇÃO NO FUNCTIONS EMULATOR
  ======================================================= */

  if (ambiente.FUNCTIONS_EMULATOR !== "true") {
    return false;
  }

  /* =======================================================
     EXIGIR HABILITAÇÃO EXPLÍCITA DA SIMULAÇÃO
  ======================================================= */

  if (
    ambiente.INNIGER_APP_CHECK_SIMULACAO_LOCAL !==
    "true"
  ) {
    return false;
  }

  /* =======================================================
     RESTRINGIR AO PROJETO DEMONSTRATIVO
  ======================================================= */

  if (
    ambiente.GCLOUD_PROJECT !==
    CONFIGURACAO_APP_CHECK.projetoLocal
  ) {
    return false;
  }

  if (
    ambiente.GOOGLE_CLOUD_PROJECT &&
    ambiente.GOOGLE_CLOUD_PROJECT !==
      CONFIGURACAO_APP_CHECK.projetoLocal
  ) {
    return false;
  }

  /* =======================================================
     EXIGIR AUTHENTICATION EMULATOR LOCAL
  ======================================================= */

  if (
    ambiente.FIREBASE_AUTH_EMULATOR_HOST !==
    CONFIGURACAO_APP_CHECK.authEmulator
  ) {
    return false;
  }

  /* =======================================================
     EXIGIR FIRESTORE EMULATOR LOCAL
  ======================================================= */

  if (
    ambiente.FIRESTORE_EMULATOR_HOST !==
    CONFIGURACAO_APP_CHECK.firestoreEmulator
  ) {
    return false;
  }

  /* =======================================================
     PROTEÇÃO ADICIONAL DE AMBIENTE
  ======================================================= */

  if (ambiente.K_CONFIGURATION) {
    return false;
  }

  /* =======================================================
     CONFIRMAR CONFIGURAÇÃO DO PROJETO FIREBASE
  ======================================================= */

  if (!projetoFirebaseLocalValido()) {
    return false;
  }

  return true;
}

/* =========================================================
   EXTRAIR TOKEN APP CHECK
========================================================= */

function extrairTokenAppCheck(
  valor: unknown,
): string | null {
  if (typeof valor !== "string") {
    return null;
  }

  if (
    valor.length === 0 ||
    valor.length >
      CONFIGURACAO_APP_CHECK.tamanhoMaximoToken
  ) {
    return null;
  }

  const formatoValido =
    /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

  if (!formatoValido.test(valor)) {
    return null;
  }

  return valor;
}

/* =========================================================
   VERIFICAR APLICAÇÃO AUTORIZADA
========================================================= */

function aplicacaoAutorizada(
  appId: string,
): boolean {
  const aplicativosPermitidos =
    (process.env.INNIGER_APP_CHECK_APP_IDS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id.length > 0);

  if (aplicativosPermitidos.length === 0) {
    return false;
  }

  return aplicativosPermitidos.includes(appId);
}

/* =========================================================
   REGISTRAR FALHA DE APP CHECK
========================================================= */

async function negarAppCheck(
  contexto: ContextoAutenticacao,
  codigo: CodigoErroAutenticacao,
): Promise<ResultadoAppCheck> {
  try {
    await registrarAuditoria({
      categoria: "seguranca",

      modulo: "seguranca",

      acao:
        codigo === "ERRO_INTERNO"
          ? "ERRO_INTERNO"
          : "APP_CHECK_INVALIDO",

      severidade:
        codigo === "ERRO_INTERNO"
          ? "erro"
          : "aviso",

      status: "negado",

      origem: "backend",

      descricao:
        "Requisição bloqueada pela validação App Check.",

      ator: {
        uid: contexto.usuario.uid,
        perfil: contexto.usuario.perfil,
      },

      contexto: contexto.auditoria,

      metadados: {
        codigoErro: codigo,
      },

      erro: {
        codigo,
        mensagem: "Falha na validação da aplicação.",
      },
    });
  } catch {
    console.error(
      "FALHA_REGISTRO_AUDITORIA_APP_CHECK",
      {
        requestId:
          contexto.auditoria.requestId,

        codigo,
      },
    );
  }

  return {
    sucesso: false,

    codigo,

    mensagem:
      "Não foi possível validar a aplicação.",
  };
}

/* =========================================================
   VALIDAR APP CHECK
========================================================= */

export async function validarAppCheck(
  contexto: ContextoAutenticacao,
  cabecalhoAppCheck: unknown,
  opcoes: OpcoesAppCheck = {},
): Promise<ResultadoAppCheck> {
  /* =======================================================
     INVALIDAR VALIDAÇÃO ANTERIOR
  ======================================================= */

  const contextoAtual: ContextoAutenticacao = {
    ...contexto,

    appCheckValidado: false,
  };

  /* =======================================================
     SIMULAÇÃO EXCLUSIVA DO AMBIENTE LOCAL

     Não representa uma validação criptográfica real.

     Operações que exigem consumo de token não podem
     utilizar a simulação.
  ======================================================= */

  if (
    cabecalhoAppCheck ===
    CONFIGURACAO_APP_CHECK.tokenSimulado
  ) {
    if (
      !simulacaoLocalPermitida() ||
      opcoes.consumirToken === true
    ) {
      return negarAppCheck(
        contextoAtual,
        "APP_CHECK_INVALIDO",
      );
    }

    console.warn(
      "APP_CHECK_SIMULADO_AMBIENTE_LOCAL",
      {
        requestId:
          contextoAtual.auditoria.requestId,

        projeto:
          CONFIGURACAO_APP_CHECK.projetoLocal,
      },
    );

    return {
      sucesso: true,

      appId:
        CONFIGURACAO_APP_CHECK.appIdSimulado,

      contexto: {
        ...contextoAtual,

        appCheckValidado: true,
      },
    };
  }

  /* =======================================================
     VERIFICAR PRESENÇA DO TOKEN
  ======================================================= */

  if (
    cabecalhoAppCheck === undefined ||
    cabecalhoAppCheck === null ||
    cabecalhoAppCheck === ""
  ) {
    return negarAppCheck(
      contextoAtual,
      "APP_CHECK_AUSENTE",
    );
  }

  /* =======================================================
     VALIDAR FORMATO
  ======================================================= */

  const token = extrairTokenAppCheck(
    cabecalhoAppCheck,
  );

  if (!token) {
    return negarAppCheck(
      contextoAtual,
      "APP_CHECK_INVALIDO",
    );
  }

  /* =======================================================
     VALIDAR TOKEN COM FIREBASE ADMIN
  ======================================================= */

  try {
    const consumirToken =
      opcoes.consumirToken === true;

    const resultado =
      await adminAppCheck.verifyToken(
        token,
        {
          consume: consumirToken,
        },
      );

    /* =====================================================
       IMPEDIR REUTILIZAÇÃO DE TOKEN CONSUMIDO
    ===================================================== */

    if (
      consumirToken &&
      resultado.alreadyConsumed === true
    ) {
      return negarAppCheck(
        contextoAtual,
        "APP_CHECK_INVALIDO",
      );
    }

    /* =====================================================
       VALIDAR IDENTIFICADOR DA APLICAÇÃO
    ===================================================== */

    if (
      typeof resultado.appId !== "string" ||
      resultado.appId.length === 0
    ) {
      return negarAppCheck(
        contextoAtual,
        "APP_CHECK_INVALIDO",
      );
    }

    /* =====================================================
       VERIFICAR LISTA DE APLICAÇÕES PERMITIDAS
    ===================================================== */

    if (!aplicacaoAutorizada(resultado.appId)) {
      return negarAppCheck(
        contextoAtual,
        "APP_CHECK_INVALIDO",
      );
    }

    /* =====================================================
       APLICAÇÃO VALIDADA
    ===================================================== */

    return {
      sucesso: true,

      appId: resultado.appId,

      contexto: {
        ...contextoAtual,

        appCheckValidado: true,
      },
    };
  } catch {
    return negarAppCheck(
      contextoAtual,
      "APP_CHECK_INVALIDO",
    );
  }
}
