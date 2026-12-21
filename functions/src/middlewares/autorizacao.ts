
import {
  cargoValido,
  cargoPossuiPermissao,
  listaPermissoesValida,
  permissaoCritica,
  permissaoExclusivaProprietario,
  proprietarioAutorizado,
  possuiTodasPermissoes,
  possuiAlgumaPermissao,
} from "../config/permissoes";

import {
  registrarAuditoria,
} from "../services/auditoriaService";

import type {
  ContextoAutenticacao,
  CodigoErroAutenticacao,
  Permissao,
} from "../types/autenticacao";

/* =========================================================
   CONFIGURAÇÕES DE SEGURANÇA
========================================================= */

const CONFIGURACAO_SEGURANCA = Object.freeze({
  autenticacaoRecenteSegundos: 300,

  toleranciaRelogioSegundos: 30,
});

/* =========================================================
   TIPOS DE AUTORIZAÇÃO
========================================================= */

export type ModoAutorizacao =
  | "todas"
  | "alguma";

export interface OpcoesAutorizacao {
  permissoes: readonly Permissao[];

  modo?: ModoAutorizacao;

  exigirAutenticacaoRecente?: boolean;

  exigirAppCheck?: boolean;
}

export type ResultadoAutorizacao =
  | {
      sucesso: true;

      contexto: ContextoAutenticacao;
    }
  | {
      sucesso: false;

      codigo: CodigoErroAutenticacao;

      mensagem: string;
    };

/* =========================================================
   VERIFICAR AUTENTICAÇÃO RECENTE
========================================================= */

export function autenticacaoRecente(
  contexto: ContextoAutenticacao,
): boolean {
  const agora =
    Math.floor(Date.now() / 1000);

  const autenticadoEm =
    contexto.usuario.autenticadoEm;

  if (
    !Number.isSafeInteger(autenticadoEm) ||
    autenticadoEm <= 0
  ) {
    return false;
  }

  const diferenca =
    agora - autenticadoEm;

  return (
    diferenca >=
      -CONFIGURACAO_SEGURANCA
        .toleranciaRelogioSegundos &&

    diferenca <=
      CONFIGURACAO_SEGURANCA
        .autenticacaoRecenteSegundos
  );
}

/* =========================================================
   REGISTRAR ACESSO NEGADO

   Uma falha no registro da auditoria nunca
   poderá transformar uma negativa em autorização.
========================================================= */

async function negarAutorizacao(
  contexto: ContextoAutenticacao,

  codigo: CodigoErroAutenticacao,

  permissoes: readonly Permissao[] = [],
): Promise<ResultadoAutorizacao> {
  try {
    await registrarAuditoria({
      categoria: "seguranca",

      modulo: "autorizacao",

      acao:
        codigo === "PERMISSAO_INSUFICIENTE"
          ? "PERMISSAO_INSUFICIENTE"
          : "ACESSO_NEGADO",

      severidade:
        codigo === "ERRO_INTERNO"
          ? "erro"
          : "aviso",

      status: "negado",

      origem: "backend",

      descricao:
        "Operação protegida não autorizada.",

      ator: {
        uid: contexto.usuario.uid,

        perfil: contexto.usuario.perfil,
      },

      contexto: contexto.auditoria,

      metadados: {
        codigoErro: codigo,

        total: permissoes.length,
      },

      erro: {
        codigo,

        mensagem: "Falha de autorização.",
      },
    });
  } catch {
    console.error(
      "FALHA_REGISTRO_AUDITORIA_AUTORIZACAO",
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
      codigo ===
        "AUTENTICACAO_RECENTE_NECESSARIA"
        ? "Confirme novamente sua identidade."
        : "Operação não autorizada.",
  };
}

/* =========================================================
   AUTORIZAR OPERAÇÃO ADMINISTRATIVA
========================================================= */

export async function autorizarAdministrador(
  contexto: ContextoAutenticacao,

  opcoes: OpcoesAutorizacao,
): Promise<ResultadoAutorizacao> {
  const usuario =
    contexto.usuario;

  /* =======================================================
     VALIDAR PERFIL ADMINISTRATIVO
  ======================================================= */

  if (usuario.perfil !== "administrador") {
    return negarAutorizacao(
      contexto,
      "ADMIN_NAO_AUTORIZADO",
    );
  }

  /* =======================================================
     VALIDAR E-MAIL
  ======================================================= */

  if (usuario.emailVerificado !== true) {
    return negarAutorizacao(
      contexto,
      "EMAIL_NAO_VERIFICADO",
    );
  }

  /* =======================================================
     VALIDAR CARGO ADMINISTRATIVO
  ======================================================= */

  if (!cargoValido(usuario.cargo)) {
    return negarAutorizacao(
      contexto,
      "ADMIN_NAO_AUTORIZADO",
    );
  }

  /* =======================================================
     VALIDAR PERMISSÕES EFETIVAS DO USUÁRIO
  ======================================================= */

  if (
    !listaPermissoesValida(
      usuario.permissoes,
    )
  ) {
    return negarAutorizacao(
      contexto,
      "PERMISSOES_DESATUALIZADAS",
    );
  }

  /* =======================================================
     VERIFICAR LIMITES DO CARGO

     Nenhuma permissão efetiva poderá ultrapassar
     os limites estabelecidos para o cargo.
  ======================================================= */

  const permissoesCompativeis =
    usuario.permissoes.every(
      (permissao) =>
        cargoPossuiPermissao(
          usuario.cargo,
          permissao,
        ),
    );

  if (!permissoesCompativeis) {
    return negarAutorizacao(
      contexto,
      "PERMISSAO_INSUFICIENTE",
    );
  }

  /* =======================================================
     VALIDAR CONFIGURAÇÃO DO ENDPOINT
  ======================================================= */

  if (
    !opcoes ||
    !listaPermissoesValida(
      opcoes.permissoes,
    ) ||
    opcoes.permissoes.length === 0
  ) {
    return negarAutorizacao(
      contexto,
      "ERRO_INTERNO",
    );
  }

  const modo =
    opcoes.modo ?? "todas";

  if (
    modo !== "todas" &&
    modo !== "alguma"
  ) {
    return negarAutorizacao(
      contexto,
      "ERRO_INTERNO",
    );
  }

  if (
    (
      opcoes.exigirAppCheck !== undefined &&
      typeof opcoes.exigirAppCheck !== "boolean"
    ) ||
    (
      opcoes.exigirAutenticacaoRecente !== undefined &&
      typeof opcoes.exigirAutenticacaoRecente !== "boolean"
    )
  ) {
    return negarAutorizacao(
      contexto,
      "ERRO_INTERNO",
    );
  }

  /* =======================================================
     IDENTIFICAR OPERAÇÕES EXCLUSIVAS DO PROPRIETÁRIO
  ======================================================= */

  const operacaoExclusivaProprietario =
    opcoes.permissoes.some(
      permissaoExclusivaProprietario,
    );

  /* =======================================================
     VALIDAR CONFIGURAÇÃO DO PROPRIETÁRIO

     O UID autorizado é obtido exclusivamente
     da variável de ambiente do backend.
  ======================================================= */

  const uidProprietario =
    process.env.INNIGER_SUPER_ADMIN_UID;

  if (
    usuario.cargo === "super_admin" ||
    operacaoExclusivaProprietario
  ) {
    if (
      typeof uidProprietario !== "string" ||
      uidProprietario.length === 0 ||
      uidProprietario.length > 128 ||
      uidProprietario !== uidProprietario.trim()
    ) {
      return negarAutorizacao(
        contexto,
        "ERRO_INTERNO",
        opcoes.permissoes,
      );
    }

    if (
      !proprietarioAutorizado(
        usuario.uid,
        usuario.cargo,
        uidProprietario,
      )
    ) {
      return negarAutorizacao(
        contexto,
        "ADMIN_NAO_AUTORIZADO",
        opcoes.permissoes,
      );
    }
  }

  /* =======================================================
     IMPEDIR INCONSISTÊNCIA DO PROPRIETÁRIO

     O UID reservado ao proprietário não poderá
     atuar administrativamente com outro cargo.
  ======================================================= */

  if (
    typeof uidProprietario === "string" &&
    uidProprietario.length > 0 &&
    usuario.uid === uidProprietario &&
    usuario.cargo !== "super_admin"
  ) {
    return negarAutorizacao(
      contexto,
      "ADMIN_NAO_AUTORIZADO",
      opcoes.permissoes,
    );
  }

  /* =======================================================
     VERIFICAR PERMISSÕES EXIGIDAS
  ======================================================= */

  const autorizado =
    modo === "alguma"
      ? possuiAlgumaPermissao(
          usuario.permissoes,
          opcoes.permissoes,
        )
      : possuiTodasPermissoes(
          usuario.permissoes,
          opcoes.permissoes,
        );

  if (!autorizado) {
    return negarAutorizacao(
      contexto,
      "PERMISSAO_INSUFICIENTE",
      opcoes.permissoes,
    );
  }

  /* =======================================================
     IDENTIFICAR OPERAÇÕES CRÍTICAS

     Mesmo no modo "alguma", a presença de uma
     permissão crítica exige proteção adicional.
  ======================================================= */

  const operacaoCritica =
    operacaoExclusivaProprietario ||
    opcoes.permissoes.some(
      permissaoCritica,
    );

  /* =======================================================
     EXIGIR APP CHECK

     Operações críticas nunca poderão desabilitar
     a exigência do App Check.
  ======================================================= */

  const exigirAppCheck =
    operacaoCritica ||
    opcoes.exigirAppCheck !== false;

  if (
    exigirAppCheck &&
    contexto.appCheckValidado !== true
  ) {
    return negarAutorizacao(
      contexto,
      "APP_CHECK_INVALIDO",
      opcoes.permissoes,
    );
  }

  /* =======================================================
     EXIGIR AUTENTICAÇÃO RECENTE

     Operações críticas exigem confirmação
     recente da identidade do administrador.
  ======================================================= */

  const exigirAutenticacaoRecente =
    operacaoCritica ||
    opcoes.exigirAutenticacaoRecente === true;

  if (
    exigirAutenticacaoRecente &&
    !autenticacaoRecente(contexto)
  ) {
    return negarAutorizacao(
      contexto,
      "AUTENTICACAO_RECENTE_NECESSARIA",
      opcoes.permissoes,
    );
  }

  /* =======================================================
     ACESSO AUTORIZADO

     O serviço responsável pela operação deverá
     registrar sua execução na auditoria persistente.
  ======================================================= */

  return {
    sucesso: true,

    contexto,
  };
}

/* =========================================================
   AUTORIZAR CLIENTE
========================================================= */

export async function autorizarCliente(
  contexto: ContextoAutenticacao,
): Promise<ResultadoAutorizacao> {
  if (
    contexto.usuario.perfil !== "cliente"
  ) {
    return negarAutorizacao(
      contexto,
      "PERMISSAO_INSUFICIENTE",
    );
  }

  if (
    contexto.usuario.emailVerificado !== true
  ) {
    return negarAutorizacao(
      contexto,
      "EMAIL_NAO_VERIFICADO",
    );
  }

  if (
    contexto.appCheckValidado !== true
  ) {
    return negarAutorizacao(
      contexto,
      "APP_CHECK_INVALIDO",
    );
  }

  return {
    sucesso: true,

    contexto,
  };
}

/* =========================================================
   AUTORIZAR ACESSO AO PRÓPRIO RECURSO

   Utilizado para proteger dados pertencentes
   exclusivamente ao cliente autenticado.

   O UID do proprietário do recurso deve ser
   recuperado pelo backend de uma fonte confiável.
========================================================= */

export async function autorizarProprietario(
  contexto: ContextoAutenticacao,

  uidProprietario: string,
): Promise<ResultadoAutorizacao> {
  const resultado =
    await autorizarCliente(contexto);

  if (!resultado.sucesso) {
    return resultado;
  }

  if (
    typeof uidProprietario !== "string" ||
    uidProprietario.length === 0 ||
    uidProprietario.length > 128 ||
    uidProprietario !== uidProprietario.trim() ||
    contexto.usuario.uid !== uidProprietario
  ) {
    return negarAutorizacao(
      contexto,
      "PERMISSAO_INSUFICIENTE",
    );
  }

  return {
    sucesso: true,

    contexto,
  };
}
