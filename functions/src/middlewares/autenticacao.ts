import { adminAuth, adminDb } from "../config/firebaseAdmin";

import {
  cargoValido,
  listaPermissoesValida,
  obterPermissoesEfetivas,
} from "../config/permissoes";

import {
  criarContextoAuditoria,
  registrarAuditoria,
} from "../services/auditoriaService";

import type {
  CodigoErroAutenticacao,
  ResultadoAutenticacao,
  IdentidadeAutenticada,
  TokenInniger,
} from "../types/autenticacao";

import type {
  ContextoAuditoria,
} from "../types/auditoria";

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const COLECAO_ADMINISTRADORES = "administradores";

const TAMANHO_MAXIMO_TOKEN = 16384;

/* =========================================================
   OBTER UID EXCLUSIVO DO PROPRIETÁRIO
========================================================= */

function obterUidSuperAdmin(): string | null {
  const uid = process.env.INNIGER_SUPER_ADMIN_UID;

  if (
    typeof uid !== "string" ||
    uid.length === 0 ||
    uid.length > 128 ||
    uid !== uid.trim() ||
    uid === "COLE_AQUI_O_UID_DO_ADMINISTRADOR"
  ) {
    return null;
  }

  return uid;
}

/* =========================================================
   EXTRAIR TOKEN BEARER
========================================================= */

function extrairToken(
  authorization: unknown,
): string | null {
  if (typeof authorization !== "string") {
    return null;
  }

  if (authorization.length > TAMANHO_MAXIMO_TOKEN) {
    return null;
  }

  const correspondencia =
    /^Bearer ([A-Za-z0-9._-]+)$/i.exec(
      authorization,
    );

  return correspondencia?.[1] ?? null;
}

/* =========================================================
   IDENTIFICAR ERROS DO FIREBASE
========================================================= */

function obterCodigoErro(
  erro: unknown,
): CodigoErroAutenticacao {
  if (
    typeof erro !== "object" ||
    erro === null ||
    !("code" in erro)
  ) {
    return "ERRO_INTERNO";
  }

  switch (erro.code) {
  case "auth/id-token-expired":
    return "TOKEN_EXPIRADO";

  case "auth/id-token-revoked":
    return "TOKEN_REVOGADO";

  case "auth/user-disabled":
    return "USUARIO_DESABILITADO";

  case "auth/user-not-found":
    return "USUARIO_NAO_ENCONTRADO";

  case "auth/invalid-id-token":
  case "auth/argument-error":
    return "TOKEN_INVALIDO";

  default:
    return "ERRO_INTERNO";
  }
}

/* =========================================================
   REGISTRAR FALHA DE AUTENTICAÇÃO
========================================================= */

async function negarAutenticacao(
  codigo: CodigoErroAutenticacao,
  contexto: ContextoAuditoria,
  usuario?: TokenInniger,
  violacaoProprietario = false,
): Promise<ResultadoAutenticacao> {
  try {
    await registrarAuditoria({
      categoria: "seguranca",
      modulo: "autenticacao",

      acao:
        codigo === "TOKEN_INVALIDO"
          ? "TOKEN_INVALIDO"
          : "ACESSO_NEGADO",

      severidade:
        violacaoProprietario || codigo === "ERRO_INTERNO"
          ? "erro"
          : "aviso",

      status: "negado",
      origem: "backend",

      descricao: violacaoProprietario
        ? "Violação da política de identidade do proprietário."
        : "Requisição protegida não autorizada.",

      ator: {
        uid: usuario?.uid ?? null,

        perfil: usuario
          ? usuario.admin === true
            ? "administrador"
            : "cliente"
          : "anonimo",
      },

      contexto,

      erro: {
        codigo,
        mensagem: "Falha de autenticação.",
      },
    });
  } catch {
    console.error(
      "FALHA_REGISTRO_AUDITORIA_AUTENTICACAO",
      {
        requestId: contexto.requestId,
        codigo,
      },
    );
  }

  return {
    sucesso: false,
    codigo,
    mensagem:
      codigo === "ERRO_INTERNO"
        ? "Não foi possível validar o acesso."
        : "Acesso não autorizado.",
  };
}

/* =========================================================
   VALIDAR IDENTIDADE DO USUÁRIO
========================================================= */

export async function autenticarRequisicao(
  authorization: unknown,
): Promise<ResultadoAutenticacao> {
  const contexto = criarContextoAuditoria();

  /* =======================================================
     VERIFICAR PRESENÇA DO TOKEN
  ======================================================= */

  if (
    authorization === undefined ||
    authorization === null ||
    authorization === ""
  ) {
    return negarAutenticacao(
      "TOKEN_AUSENTE",
      contexto,
    );
  }

  const token = extrairToken(authorization);

  if (!token) {
    return negarAutenticacao(
      "TOKEN_INVALIDO",
      contexto,
    );
  }

  /* =======================================================
     VALIDAR TOKEN DO FIREBASE
  ======================================================= */

  let usuario: TokenInniger;

  try {
    usuario = await adminAuth.verifyIdToken(
      token,
      true,
    );
  } catch (erro: unknown) {
    return negarAutenticacao(
      obterCodigoErro(erro),
      contexto,
    );
  }

  /* =======================================================
     VALIDAR E-MAIL
  ======================================================= */

  if (usuario.email_verified !== true) {
    return negarAutenticacao(
      "EMAIL_NAO_VERIFICADO",
      contexto,
      usuario,
    );
  }

  /* =======================================================
     IDENTIFICAR PROPRIETÁRIO CONFIGURADO
  ======================================================= */

  const uidSuperAdmin = obterUidSuperAdmin();

  const ehProprietario =
    uidSuperAdmin !== null &&
    usuario.uid === uidSuperAdmin;

  /* =======================================================
     IMPEDIR QUE O PROPRIETÁRIO SEJA TRATADO COMO CLIENTE
  ======================================================= */

  if (
    ehProprietario &&
    (
      usuario.admin !== true ||
      usuario.cargo !== "super_admin"
    )
  ) {
    return negarAutenticacao(
      "ADMIN_NAO_AUTORIZADO",
      contexto,
      usuario,
      true,
    );
  }

  /* =======================================================
     IDENTIFICAR CLIENTE
  ======================================================= */

  if (usuario.admin !== true) {
    /*
     * Impede que tokens com informações administrativas
     * inconsistentes sejam tratados como clientes comuns.
     */

    if (
      (
        usuario.admin !== undefined &&
        usuario.admin !== false
      ) ||
      usuario.cargo !== undefined ||
      usuario.versaoPermissoes !== undefined
    ) {
      return negarAutenticacao(
        "ADMIN_NAO_AUTORIZADO",
        contexto,
        usuario,
      );
    }

    const identidade: IdentidadeAutenticada = {
      uid: usuario.uid,
      perfil: "cliente",
      emailVerificado: true,
      autenticadoEm: usuario.auth_time,
    };

    return {
      sucesso: true,

      contexto: {
        usuario: identidade,
        auditoria: contexto,
        appCheckValidado: false,
      },
    };
  }

  /* =======================================================
     EXIGIR CONFIGURAÇÃO DO PROPRIETÁRIO

     Sem a configuração válida, nenhum acesso
     administrativo será autorizado.
  ======================================================= */

  if (uidSuperAdmin === null) {
    console.error(
      "CONFIGURACAO_SUPER_ADMIN_INVALIDA",
      {
        requestId: contexto.requestId,
      },
    );

    return negarAutenticacao(
      "ERRO_INTERNO",
      contexto,
      usuario,
    );
  }

  /* =======================================================
     VALIDAR CARGO PRESENTE NO TOKEN
  ======================================================= */

  if (!cargoValido(usuario.cargo)) {
    return negarAutenticacao(
      "ADMIN_NAO_AUTORIZADO",
      contexto,
      usuario,
    );
  }

  /* =======================================================
     PROTEGER EXCLUSIVIDADE DO SUPER ADMIN

     Somente o UID configurado no backend poderá
     possuir o cargo super_admin.
  ======================================================= */

  if (
    usuario.cargo === "super_admin" &&
    !ehProprietario
  ) {
    return negarAutenticacao(
      "ADMIN_NAO_AUTORIZADO",
      contexto,
      usuario,
      true,
    );
  }

  /* =======================================================
     VALIDAR ADMINISTRADOR NO FIRESTORE
  ======================================================= */

  try {
    const documento = await adminDb
      .collection(COLECAO_ADMINISTRADORES)
      .doc(usuario.uid)
      .get();

    if (!documento.exists) {
      return negarAutenticacao(
        "ADMIN_NAO_ENCONTRADO",
        contexto,
        usuario,
      );
    }

    const administrador = documento.data();

    if (
      !administrador ||
      administrador.uid !== usuario.uid
    ) {
      return negarAutenticacao(
        "ADMIN_NAO_AUTORIZADO",
        contexto,
        usuario,
      );
    }

    /* =====================================================
       VERIFICAR STATUS DA CONTA
    ===================================================== */

    if (administrador.status === "bloqueado") {
      return negarAutenticacao(
        "CONTA_BLOQUEADA",
        contexto,
        usuario,
      );
    }

    if (administrador.status !== "ativo") {
      return negarAutenticacao(
        "CONTA_INATIVA",
        contexto,
        usuario,
      );
    }

    /* =====================================================
       VALIDAR CARGO
    ===================================================== */

    if (
      !cargoValido(administrador.cargo) ||
      administrador.cargo !== usuario.cargo
    ) {
      return negarAutenticacao(
        "ADMIN_NAO_AUTORIZADO",
        contexto,
        usuario,
      );
    }

    /* =====================================================
       VALIDAR EXCLUSIVIDADE NO FIRESTORE
    ===================================================== */

    if (
      (
        administrador.cargo === "super_admin" &&
        !ehProprietario
      ) ||
      (
        ehProprietario &&
        administrador.cargo !== "super_admin"
      )
    ) {
      return negarAutenticacao(
        "ADMIN_NAO_AUTORIZADO",
        contexto,
        usuario,
        true,
      );
    }

    /* =====================================================
       VALIDAR VERSÃO DAS PERMISSÕES
    ===================================================== */

    const versao =
      administrador.versaoPermissoes;

    if (
      typeof versao !== "number" ||
      !Number.isSafeInteger(versao) ||
      versao < 1 ||
      usuario.versaoPermissoes !== versao
    ) {
      return negarAutenticacao(
        "PERMISSOES_DESATUALIZADAS",
        contexto,
        usuario,
      );
    }

    /* =====================================================
       VALIDAR PERMISSÕES REGISTRADAS
    ===================================================== */

    if (
      !listaPermissoesValida(
        administrador.permissoes,
      )
    ) {
      return negarAutenticacao(
        "ADMIN_NAO_AUTORIZADO",
        contexto,
        usuario,
      );
    }

    const permissoes =
      obterPermissoesEfetivas(
        administrador.cargo,
        administrador.permissoes,
      );

    /* =====================================================
       CONSTRUIR IDENTIDADE ADMINISTRATIVA
    ===================================================== */

    const identidade: IdentidadeAutenticada = {
      uid: usuario.uid,

      perfil: "administrador",

      emailVerificado: true,

      autenticadoEm: usuario.auth_time,

      cargo: administrador.cargo,

      permissoes,

      versaoPermissoes: versao,
    };

    return {
      sucesso: true,

      contexto: {
        usuario: identidade,
        auditoria: contexto,
        appCheckValidado: false,
      },
    };
  } catch {
    return negarAutenticacao(
      "ERRO_INTERNO",
      contexto,
      usuario,
    );
  }
}