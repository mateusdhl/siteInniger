
import { createHash } from "node:crypto";

import {
  Timestamp,
  FieldValue,
} from "firebase-admin/firestore";

import { adminDb } from "../config/firebaseAdmin";

import {
  registrarAuditoria,
} from "../services/auditoriaService";

import type {
  ContextoAutenticacao,
} from "../types/autenticacao";

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const COLECAO_RATE_LIMIT = "controleRequisicoes";

const RETENCAO_SEGUNDOS = 86400;

/* =========================================================
   POLÍTICAS DE LIMITAÇÃO
========================================================= */

export const POLITICAS_RATE_LIMIT = Object.freeze({
  consulta: Object.freeze({
    limite: 120,
    janelaSegundos: 60,
  }),

  operacaoCliente: Object.freeze({
    limite: 30,
    janelaSegundos: 60,
  }),

  operacaoAdministrativa: Object.freeze({
    limite: 60,
    janelaSegundos: 60,
  }),

  operacaoCritica: Object.freeze({
    limite: 10,
    janelaSegundos: 60,
  }),

  pagamento: Object.freeze({
    limite: 5,
    janelaSegundos: 60,
  }),

  exportacao: Object.freeze({
    limite: 3,
    janelaSegundos: 300,
  }),
});

/* =========================================================
   TIPOS
========================================================= */

export type PoliticaRateLimit =
  keyof typeof POLITICAS_RATE_LIMIT;

export type ResultadoRateLimit =
  | {
      sucesso: true;
      limite: number;
      restantes: number;
      reiniciaEm: number;
    }
  | {
      sucesso: false;

      codigo:
        | "LIMITE_REQUISICOES_EXCEDIDO"
        | "ERRO_INTERNO";

      mensagem: string;
      tentarNovamenteEm: number;
    };

interface ControleInterno {
  permitido: boolean;
  restantes: number;
  registrarBloqueio: boolean;
}

/* =========================================================
   VALIDAR POLÍTICA
========================================================= */

function politicaValida(
  politica: unknown,
): politica is PoliticaRateLimit {
  return (
    typeof politica === "string" &&
    Object.prototype.hasOwnProperty.call(
      POLITICAS_RATE_LIMIT,
      politica,
    )
  );
}

/* =========================================================
   GERAR IDENTIFICADOR DO CONTROLE
========================================================= */

function gerarIdentificador(
  uid: string,
  politica: PoliticaRateLimit,
  inicioJanela: number,
): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        uid,
        politica,
        inicioJanela,
      ]),
    )
    .digest("hex");
}

/* =========================================================
   REGISTRAR LIMITE EXCEDIDO
========================================================= */

async function registrarLimiteExcedido(
  contexto: ContextoAutenticacao,
  limite: number,
): Promise<void> {
  try {
    await registrarAuditoria({
      categoria: "seguranca",

      modulo: "seguranca",

      acao: "LIMITE_REQUISICOES_EXCEDIDO",

      severidade: "aviso",

      status: "negado",

      origem: "backend",

      descricao:
        "Limite de requisições excedido.",

      ator: {
        uid: contexto.usuario.uid,
        perfil: contexto.usuario.perfil,
      },

      contexto: contexto.auditoria,

      metadados: {
        total: limite,
        codigoErro:
          "LIMITE_REQUISICOES_EXCEDIDO",
      },

      erro: {
        codigo:
          "LIMITE_REQUISICOES_EXCEDIDO",

        mensagem:
          "Limite de requisições excedido.",
      },
    });
  } catch {
    console.error(
      "FALHA_AUDITORIA_RATE_LIMIT",
      {
        requestId:
          contexto.auditoria.requestId,
      },
    );
  }
}

/* =========================================================
   VALIDAR LIMITE DE REQUISIÇÕES
========================================================= */

export async function verificarRateLimit(
  contexto: ContextoAutenticacao,
  politica: PoliticaRateLimit,
): Promise<ResultadoRateLimit> {
  /* =======================================================
     VALIDAR CONFIGURAÇÃO
  ======================================================= */

  if (
    !politicaValida(politica) ||
    typeof contexto.usuario.uid !== "string" ||
    contexto.usuario.uid.length === 0 ||
    contexto.appCheckValidado !== true
  ) {
    return {
      sucesso: false,
      codigo: "ERRO_INTERNO",
      mensagem:
        "Não foi possível validar a requisição.",
      tentarNovamenteEm: 60,
    };
  }

  const configuracao =
    POLITICAS_RATE_LIMIT[politica];

  const agora = Math.floor(Date.now() / 1000);

  /* =======================================================
     CALCULAR JANELA DE CONTROLE
  ======================================================= */

  const inicioJanela =
    Math.floor(
      agora / configuracao.janelaSegundos,
    ) * configuracao.janelaSegundos;

  const fimJanela =
    inicioJanela +
    configuracao.janelaSegundos;

  const identificador = gerarIdentificador(
    contexto.usuario.uid,
    politica,
    inicioJanela,
  );

  const referencia = adminDb
    .collection(COLECAO_RATE_LIMIT)
    .doc(identificador);

  /* =======================================================
     EXECUTAR TRANSAÇÃO
  ======================================================= */

  try {
    const resultado =
      await adminDb.runTransaction<ControleInterno>(
        async (transacao) => {
          const documento =
            await transacao.get(referencia);

          /* ===============================================
             PRIMEIRA REQUISIÇÃO DA JANELA
          =============================================== */

          if (!documento.exists) {
            transacao.create(referencia, {
              politica,

              quantidade: 1,

              bloqueioRegistrado: false,

              inicioJanela:
                Timestamp.fromMillis(
                  inicioJanela * 1000,
                ),

              fimJanela:
                Timestamp.fromMillis(
                  fimJanela * 1000,
                ),

              expiraEm:
                Timestamp.fromMillis(
                  (
                    fimJanela +
                    RETENCAO_SEGUNDOS
                  ) * 1000,
                ),

              criadoEm:
                FieldValue.serverTimestamp(),

              atualizadoEm:
                FieldValue.serverTimestamp(),
            });

            return {
              permitido: true,

              restantes:
                configuracao.limite - 1,

              registrarBloqueio: false,
            };
          }

          /* ===============================================
             VALIDAR REGISTRO EXISTENTE
          =============================================== */

          const dados = documento.data();

          const quantidade =
            dados?.quantidade;

          if (
            !dados ||
            typeof quantidade !== "number" ||
            !Number.isSafeInteger(quantidade) ||
            quantidade < 1 ||
            dados.politica !== politica
          ) {
            throw new Error(
              "CONTROLE_RATE_LIMIT_INVALIDO",
            );
          }

          /* ===============================================
             VERIFICAR LIMITE EXCEDIDO
          =============================================== */

          if (
            quantidade >= configuracao.limite
          ) {
            const primeiroBloqueio =
              dados.bloqueioRegistrado !== true;

            if (primeiroBloqueio) {
              transacao.update(referencia, {
                bloqueioRegistrado: true,

                atualizadoEm:
                  FieldValue.serverTimestamp(),
              });
            }

            return {
              permitido: false,

              restantes: 0,

              registrarBloqueio:
                primeiroBloqueio,
            };
          }

          /* ===============================================
             INCREMENTAR CONTADOR
          =============================================== */

          const novaQuantidade =
            quantidade + 1;

          transacao.update(referencia, {
            quantidade: novaQuantidade,

            atualizadoEm:
              FieldValue.serverTimestamp(),
          });

          return {
            permitido: true,

            restantes:
              configuracao.limite -
              novaQuantidade,

            registrarBloqueio: false,
          };
        },
      );

    /* =====================================================
       REQUISIÇÃO BLOQUEADA
    ===================================================== */

    if (!resultado.permitido) {
      if (resultado.registrarBloqueio) {
        await registrarLimiteExcedido(
          contexto,
          configuracao.limite,
        );
      }

      return {
        sucesso: false,

        codigo:
          "LIMITE_REQUISICOES_EXCEDIDO",

        mensagem:
          "Muitas requisições. Tente novamente mais tarde.",

        tentarNovamenteEm: Math.max(
          1,
          fimJanela -
            Math.floor(Date.now() / 1000),
        ),
      };
    }

    /* =====================================================
       REQUISIÇÃO PERMITIDA
    ===================================================== */

    return {
      sucesso: true,

      limite: configuracao.limite,

      restantes: resultado.restantes,

      reiniciaEm: fimJanela,
    };
  } catch {
    /* =====================================================
       FALHA INTERNA — NEGAR POR SEGURANÇA
    ===================================================== */

    console.error(
      "FALHA_CONTROLE_RATE_LIMIT",
      {
        requestId:
          contexto.auditoria.requestId,
      },
    );

    return {
      sucesso: false,

      codigo: "ERRO_INTERNO",

      mensagem:
        "Serviço temporariamente indisponível.",

      tentarNovamenteEm: 60,
    };
  }
}
