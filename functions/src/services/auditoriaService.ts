
import {
  FieldValue,
  type DocumentData,
  type DocumentReference,
  type Transaction,
  type WriteBatch,
} from "firebase-admin/firestore";

import { randomUUID } from "node:crypto";

import { adminDb } from "../config/firebaseAdmin";

import {
  COLECOES_AUDITORIA,
  VERSAO_SCHEMA_AUDITORIA,
  type NovoEventoAuditoria,
  type ContextoAuditoria,
} from "../types/auditoria";

import {
  sanitizarDadosAuditoria,
  sanitizarTextoAuditoria,
  sanitizarCamposAlterados,
} from "../utils/sanitizarAuditoria";

/* =========================================================
   TIPOS INTERNOS
========================================================= */

interface RegistroPreparado {
  id: string;
  referencia: DocumentReference;
  dados: DocumentData;
}

interface ResultadoAuditoria {
  id: string;
  colecao: string;
}

/* =========================================================
   IDENTIFICADOR DA REQUISIÇÃO
========================================================= */

export function gerarRequestId(): string {
  return randomUUID();
}

/* =========================================================
   AMBIENTE DA APLICAÇÃO
========================================================= */

function obterAmbiente(): ContextoAuditoria["ambiente"] {
  if (process.env.NODE_ENV === "test") {
    return "teste";
  }

  if (
    process.env.FUNCTIONS_EMULATOR === "true" ||
    process.env.NODE_ENV === "development"
  ) {
    return "desenvolvimento";
  }

  if (process.env.K_SERVICE) {
    return "producao";
  }

  return "desenvolvimento";
}

/* =========================================================
   CONTEXTO DA AUDITORIA
========================================================= */

export function criarContextoAuditoria(
  requestId: string = gerarRequestId(),
  correlationId?: string,
): ContextoAuditoria {
  return {
    requestId,
    ambiente: obterAmbiente(),

    ...(correlationId
      ? { correlationId }
      : {}),
  };
}

/* =========================================================
   VALIDAÇÃO DE IDENTIFICADORES
========================================================= */

function validarIdentificador(
  valor: string,
  campo: string,
): string {
  if (
    typeof valor !== "string" ||
    valor.length === 0 ||
    valor.length > 128 ||
    !/^[a-zA-Z0-9_-]+$/.test(valor)
  ) {
    throw new Error(
      `Identificador inválido: ${campo}`,
    );
  }

  return valor;
}

/* =========================================================
   PREPARAÇÃO DO REGISTRO
========================================================= */

function prepararRegistro(
  evento: NovoEventoAuditoria,
): RegistroPreparado {
  if (
    !Object.prototype.hasOwnProperty.call(
      COLECOES_AUDITORIA,
      evento.categoria,
    )
  ) {
    throw new Error(
      "Categoria de auditoria inválida.",
    );
  }

  const colecao =
    COLECOES_AUDITORIA[evento.categoria];

  const referencia = adminDb
    .collection(colecao)
    .doc();

  const contexto = {
    requestId: validarIdentificador(
      evento.contexto.requestId,
      "requestId",
    ),

    ambiente: obterAmbiente(),

    ...(evento.contexto.correlationId
      ? {
          correlationId: validarIdentificador(
            evento.contexto.correlationId,
            "correlationId",
          ),
        }
      : {}),

    ...(evento.contexto.idempotencyKey
      ? {
          idempotencyKey: validarIdentificador(
            evento.contexto.idempotencyKey,
            "idempotencyKey",
          ),
        }
      : {}),

    ...(evento.contexto.versaoAplicacao
      ? {
          versaoAplicacao: sanitizarTextoAuditoria(
            evento.contexto.versaoAplicacao,
          ),
        }
      : {}),
  };

  const dados: DocumentData = {
    id: referencia.id,

    versaoSchema: VERSAO_SCHEMA_AUDITORIA,

    categoria: evento.categoria,
    modulo: evento.modulo,
    acao: evento.acao,

    severidade: evento.severidade,
    status: evento.status,
    origem: evento.origem,

    descricao: sanitizarTextoAuditoria(
      evento.descricao,
    ),

    ator: {
      uid:
        evento.categoria === "analitico"
          ? null
          : evento.ator.uid === null
            ? null
            : validarIdentificador(
                evento.ator.uid,
                "ator.uid",
              ),

      perfil: evento.ator.perfil,
    },

    contexto,

    criadoEm: FieldValue.serverTimestamp(),
  };

  /* =======================================================
     ENTIDADE AFETADA
  ======================================================= */

  if (
    evento.entidade &&
    evento.categoria !== "analitico"
  ) {
    dados.entidade = {
      tipo: validarIdentificador(
        evento.entidade.tipo,
        "entidade.tipo",
      ),

      id: validarIdentificador(
        evento.entidade.id,
        "entidade.id",
      ),
    };
  }

  /* =======================================================
     ALTERAÇÕES REALIZADAS
  ======================================================= */

  if (
    evento.alteracoes &&
    evento.categoria !== "analitico"
  ) {
    dados.alteracoes = {
      camposAlterados:
        sanitizarCamposAlterados(
          evento.alteracoes.camposAlterados,
        ),

      ...(evento.alteracoes.antes
        ? {
            antes: sanitizarDadosAuditoria(
              evento.alteracoes.antes,
            ),
          }
        : {}),

      ...(evento.alteracoes.depois
        ? {
            depois: sanitizarDadosAuditoria(
              evento.alteracoes.depois,
            ),
          }
        : {}),
    };
  }

  /* =======================================================
     METADADOS
  ======================================================= */

  if (evento.metadados) {
    const metadados = sanitizarDadosAuditoria(
      evento.metadados,
    );

    if (evento.categoria === "analitico") {
      const permitidos = [
        "quantidade",
        "valorCentavos",
        "moeda",
        "duracaoMs",
        "total",
        "totalItens",
        "totalRegistros",
      ];

      dados.metadados = Object.fromEntries(
        Object.entries(metadados).filter(
          ([chave, valor]) =>
            permitidos.includes(chave) &&
            (
              typeof valor === "number" ||
              (
                chave === "moeda" &&
                valor === "BRL"
              )
            ),
        ),
      );
    } else {
      dados.metadados = metadados;
    }
  }

  /* =======================================================
     INFORMAÇÕES DE ERRO
  ======================================================= */

  if (evento.erro) {
    dados.erro = {
      codigo: validarIdentificador(
        evento.erro.codigo,
        "erro.codigo",
      ),

      mensagem: "Falha registrada pelo backend.",
    };
  }

  return {
    id: referencia.id,
    referencia,
    dados,
  };
}

/* =========================================================
   REGISTRAR EVENTO INDIVIDUAL
========================================================= */

export async function registrarAuditoria(
  evento: NovoEventoAuditoria,
): Promise<ResultadoAuditoria> {
  const registro = prepararRegistro(evento);

  await registro.referencia.create(
    registro.dados,
  );

  return {
    id: registro.id,
    colecao:
      COLECOES_AUDITORIA[evento.categoria],
  };
}

/* =========================================================
   REGISTRAR EVENTO EM TRANSAÇÃO
========================================================= */

export function registrarAuditoriaEmTransacao(
  transacao: Transaction,
  evento: NovoEventoAuditoria,
): ResultadoAuditoria {
  const registro = prepararRegistro(evento);

  transacao.create(
    registro.referencia,
    registro.dados,
  );

  return {
    id: registro.id,
    colecao:
      COLECOES_AUDITORIA[evento.categoria],
  };
}

/* =========================================================
   REGISTRAR EVENTO EM LOTE
========================================================= */

export function registrarAuditoriaEmLote(
  lote: WriteBatch,
  evento: NovoEventoAuditoria,
): ResultadoAuditoria {
  const registro = prepararRegistro(evento);

  lote.create(
    registro.referencia,
    registro.dados,
  );

  return {
    id: registro.id,
    colecao:
      COLECOES_AUDITORIA[evento.categoria],
  };
}
