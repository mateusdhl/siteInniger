
import {
  FieldValue,
  type Transaction,
} from "firebase-admin/firestore";

import {
  TODAS_PERMISSOES,
  listaPermissoesValida,
} from "../config/permissoes";

import type {
  Permissao,
} from "../types/autenticacao";

/* =========================================================
   CONFIGURAÇÕES DA MIGRAÇÃO
========================================================= */

const CONFIGURACAO = Object.freeze({
  projeto: "demo-inniger",

  colecaoAdministradores: "administradores",

  colecaoMigracoes: "migracoesAdministrativas",

  migracaoId: "permissoes-proprietario-v2",

  totalPermissoesEsperado: 49,

  portaAuth: 9099,

  portaFirestore: 8080,
});

/* =========================================================
   TIPOS
========================================================= */

interface RegistroProprietario {
  uid: string;

  cargo: "super_admin";

  status: "ativo";

  permissoes: Permissao[];

  versaoPermissoes: number;
}

interface RegistroMigracao {
  uid: string;

  status: "pendente" | "concluida";

  versaoAnterior: number;

  versaoDestino: number;

  permissoesDestino: Permissao[];
}

/* =========================================================
   VALIDAR VERSÃO
========================================================= */

function versaoValida(
  valor: unknown,
): valor is number {
  return (
    typeof valor === "number" &&
    Number.isSafeInteger(valor) &&
    valor > 0 &&
    valor < Number.MAX_SAFE_INTEGER
  );
}

/* =========================================================
   COMPARAR PERMISSÕES
========================================================= */

function permissoesIguais(
  primeira: readonly Permissao[],

  segunda: readonly Permissao[],
): boolean {
  if (
    primeira.length !== segunda.length
  ) {
    return false;
  }

  const conjunto =
    new Set(primeira);

  return segunda.every(
    (permissao) =>
      conjunto.has(permissao),
  );
}

/* =========================================================
   VALIDAR EMULADOR LOCAL
========================================================= */

function emuladorLocalValido(
  endereco: unknown,

  porta: number,
): boolean {
  if (typeof endereco !== "string") {
    return false;
  }

  return (
    endereco === `127.0.0.1:${porta}` ||
    endereco === `localhost:${porta}` ||
    endereco === `[::1]:${porta}`
  );
}

/* =========================================================
   VALIDAR AMBIENTE DE EXECUÇÃO

   Esta validação deve acontecer antes da
   inicialização do Firebase Admin SDK.
========================================================= */

function validarAmbiente(): void {
  if (
    process.env.GCLOUD_PROJECT !==
    CONFIGURACAO.projeto
  ) {
    throw new Error(
      "Projeto local não autorizado.",
    );
  }

  if (
    process.env.GOOGLE_CLOUD_PROJECT &&
    process.env.GOOGLE_CLOUD_PROJECT !==
      CONFIGURACAO.projeto
  ) {
    throw new Error(
      "Configuração de projeto inconsistente.",
    );
  }

  if (
    process.env.K_SERVICE ||
    process.env.FUNCTION_TARGET ||
    process.env.NODE_ENV === "production"
  ) {
    throw new Error(
      "Execução em produção não permitida.",
    );
  }

  if (
    !emuladorLocalValido(
      process.env.FIREBASE_AUTH_EMULATOR_HOST,

      CONFIGURACAO.portaAuth,
    )
  ) {
    throw new Error(
      "Emulador Authentication não autorizado.",
    );
  }

  if (
    !emuladorLocalValido(
      process.env.FIRESTORE_EMULATOR_HOST,

      CONFIGURACAO.portaFirestore,
    )
  ) {
    throw new Error(
      "Emulador Firestore não autorizado.",
    );
  }

  if (
    process.env.FIREBASE_CONFIG
  ) {
    throw new Error(
      "Remova FIREBASE_CONFIG antes da execução.",
    );
  }

  process.env.NODE_ENV = "development";
}

/* =========================================================
   OBTER UID DO PROPRIETÁRIO
========================================================= */

function obterUidProprietario(): string {
  const uid =
    process.env.INNIGER_SUPER_ADMIN_UID;

  if (
    typeof uid !== "string" ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)
  ) {
    throw new Error(
      "UID do proprietário inválido ou ausente.",
    );
  }

  return uid;
}

/* =========================================================
   VALIDAR REGISTRO ADMINISTRATIVO
========================================================= */

function validarRegistroProprietario(
  dados: unknown,

  uid: string,
): RegistroProprietario {
  if (
    typeof dados !== "object" ||
    dados === null
  ) {
    throw new Error(
      "Registro administrativo inválido.",
    );
  }

  const registro =
    dados as Record<string, unknown>;

  if (
    registro.uid !== uid ||
    registro.cargo !== "super_admin" ||
    registro.status !== "ativo" ||
    !listaPermissoesValida(
      registro.permissoes,
    ) ||
    !versaoValida(
      registro.versaoPermissoes,
    )
  ) {
    throw new Error(
      "Registro do proprietário inconsistente.",
    );
  }

  return {
    uid,

    cargo: "super_admin",

    status: "ativo",

    permissoes: registro.permissoes,

    versaoPermissoes:
      registro.versaoPermissoes,
  };
}

/* =========================================================
   VALIDAR REGISTRO DE MIGRAÇÃO
========================================================= */

function validarRegistroMigracao(
  dados: unknown,

  uid: string,
): RegistroMigracao {
  if (
    typeof dados !== "object" ||
    dados === null
  ) {
    throw new Error(
      "Registro de migração inválido.",
    );
  }

  const registro =
    dados as Record<string, unknown>;

  if (
    registro.uid !== uid ||
    (
      registro.status !== "pendente" &&
      registro.status !== "concluida"
    ) ||
    !versaoValida(
      registro.versaoAnterior,
    ) ||
    !versaoValida(
      registro.versaoDestino,
    ) ||
    registro.versaoDestino !==
      registro.versaoAnterior + 1 ||
    !listaPermissoesValida(
      registro.permissoesDestino,
    ) ||
    !permissoesIguais(
      registro.permissoesDestino,
      TODAS_PERMISSOES,
    )
  ) {
    throw new Error(
      "Migração existente inconsistente.",
    );
  }

  return {
    uid,

    status: registro.status,

    versaoAnterior:
      registro.versaoAnterior,

    versaoDestino:
      registro.versaoDestino,

    permissoesDestino:
      registro.permissoesDestino,
  };
}

/* =========================================================
   EXECUTAR MIGRAÇÃO
========================================================= */

async function executarMigracao(): Promise<void> {
  validarAmbiente();

  const uid =
    obterUidProprietario();

  const argumentos =
    process.argv.slice(2);

  if (
    argumentos.length > 1 ||
    argumentos.some(
      (argumento) =>
        argumento !== "--aplicar",
    )
  ) {
    throw new Error(
      "Argumentos de execução inválidos.",
    );
  }

  const aplicar =
    argumentos.includes("--aplicar");

  /* =======================================================
     VALIDAR CATÁLOGO DE PERMISSÕES
  ======================================================= */

  if (
    !listaPermissoesValida(
      TODAS_PERMISSOES,
    ) ||
    TODAS_PERMISSOES.length !==
      CONFIGURACAO.totalPermissoesEsperado
  ) {
    throw new Error(
      "Catálogo de permissões inconsistente.",
    );
  }

  /* =======================================================
     IMPORTAÇÕES APÓS VALIDAÇÃO DO AMBIENTE
  ======================================================= */

  const {
    adminApp,
    adminAuth,
    adminDb,
  } = await import(
    "../config/firebaseAdmin.js"
  );

  const {
    criarContextoAuditoria,
    registrarAuditoria,
    registrarAuditoriaEmTransacao,
  } = await import(
    "../services/auditoriaService.js"
  );

  const {
    deleteApp,
  } = await import(
    "firebase-admin/app"
  );

  const contextoAuditoria =
    criarContextoAuditoria();

  let migracaoIniciada = false;

  try {
    /* =====================================================
       VALIDAR CONTA NO AUTHENTICATION
    ===================================================== */

    const conta =
      await adminAuth.getUser(uid);

    if (
      conta.uid !== uid ||
      conta.disabled ||
      !conta.emailVerified
    ) {
      throw new Error(
        "Conta do proprietário não autorizada.",
      );
    }

    const claims =
      conta.customClaims ?? {};

    if (
      claims.admin !== true ||
      claims.cargo !== "super_admin" ||
      !versaoValida(
        claims.versaoPermissoes,
      )
    ) {
      throw new Error(
        "Custom Claims administrativas inválidas.",
      );
    }

    /* =====================================================
       REFERÊNCIAS DO FIRESTORE
    ===================================================== */

    const referenciaAdministrador =
      adminDb
        .collection(
          CONFIGURACAO.colecaoAdministradores,
        )
        .doc(uid);

    const referenciaMigracao =
      adminDb
        .collection(
          CONFIGURACAO.colecaoMigracoes,
        )
        .doc(CONFIGURACAO.migracaoId);

    const [
      documentoAdministrador,

      documentoMigracao,
    ] = await adminDb.getAll(
      referenciaAdministrador,

      referenciaMigracao,
    );

    if (!documentoAdministrador.exists) {
      throw new Error(
        "Proprietário não encontrado no Firestore.",
      );
    }

    const administrador =
      validarRegistroProprietario(
        documentoAdministrador.data(),

        uid,
      );

    const migracaoExistente =
      documentoMigracao.exists
        ? validarRegistroMigracao(
            documentoMigracao.data(),

            uid,
          )
        : null;

    /* =====================================================
       VERIFICAR MIGRAÇÃO ANTERIOR
    ===================================================== */

    if (
      migracaoExistente?.status ===
      "concluida"
    ) {
      if (
        administrador.versaoPermissoes !==
          migracaoExistente.versaoDestino ||

        claims.versaoPermissoes !==
          migracaoExistente.versaoDestino ||

        !permissoesIguais(
          administrador.permissoes,

          TODAS_PERMISSOES,
        )
      ) {
        throw new Error(
          "Migração concluída com registros inconsistentes.",
        );
      }

      console.info(
        "Migração já concluída. Nenhuma alteração necessária.",
      );

      return;
    }

    /* =====================================================
       DEFINIR VERSÃO DE DESTINO
    ===================================================== */

    const versaoAnterior =
      migracaoExistente?.versaoAnterior ??
      administrador.versaoPermissoes;

    const versaoDestino =
      migracaoExistente?.versaoDestino ??
      versaoAnterior + 1;

    if (!versaoValida(versaoDestino)) {
      throw new Error(
        "Versão de destino inválida.",
      );
    }

    /* =====================================================
       VALIDAR CONSISTÊNCIA INICIAL
    ===================================================== */

    if (migracaoExistente) {
      if (
        administrador.versaoPermissoes !==
          versaoDestino ||

        !permissoesIguais(
          administrador.permissoes,

          TODAS_PERMISSOES,
        ) ||

        (
          claims.versaoPermissoes !==
            versaoAnterior &&

          claims.versaoPermissoes !==
            versaoDestino
        )
      ) {
        throw new Error(
          "Não foi possível retomar a migração.",
        );
      }
    } else {
      if (
        claims.versaoPermissoes !==
        administrador.versaoPermissoes
      ) {
        throw new Error(
          "Versões administrativas divergentes.",
        );
      }

      if (
        permissoesIguais(
          administrador.permissoes,

          TODAS_PERMISSOES,
        )
      ) {
        console.info(
          "Proprietário já possui todas as permissões.",
        );

        return;
      }
    }

    /* =====================================================
       IDENTIFICAR NOVAS PERMISSÕES
    ===================================================== */

    const novasPermissoes =
      TODAS_PERMISSOES.filter(
        (permissao) =>
          !administrador.permissoes.includes(
            permissao,
          ),
      );

    /* =====================================================
       EXIBIR PLANO DA MIGRAÇÃO
    ===================================================== */

    console.info(
      "\nINNIGER - MIGRAÇÃO ADMINISTRATIVA\n",
    );

    console.table({
      projeto: CONFIGURACAO.projeto,

      modo: aplicar
        ? "APLICACAO"
        : "SIMULACAO",

      cargo: administrador.cargo,

      status: administrador.status,

      permissoesAtuais:
        administrador.permissoes.length,

      permissoesDestino:
        TODAS_PERMISSOES.length,

      novasPermissoes:
        novasPermissoes.length,

      versaoFirestore:
        administrador.versaoPermissoes,

      versaoClaims:
        claims.versaoPermissoes,

      versaoDestino,

      retomada:
        migracaoExistente !== null,
    });

    if (novasPermissoes.length > 0) {
      console.info(
        "\nNovas permissões:\n",
      );

      novasPermissoes.forEach(
        (permissao) =>
          console.info(
            `- ${permissao}`,
          ),
      );
    }

    /* =====================================================
       MODO SIMULAÇÃO

       Nenhuma alteração no Firestore ou Auth.
    ===================================================== */

    if (!aplicar) {
      console.info(
        "\nSimulação concluída. Nenhum registro alterado.",
      );

      return;
    }

    migracaoIniciada = true;

    /* =====================================================
       ATUALIZAR FIRESTORE

       A alteração administrativa e a auditoria
       são realizadas na mesma transação.
    ===================================================== */

    if (!migracaoExistente) {
      await adminDb.runTransaction(
        async (transacao: Transaction) => {
          const documentoAtual =
            await transacao.get(
              referenciaAdministrador,
            );

          const controleAtual =
            await transacao.get(
              referenciaMigracao,
            );

          if (controleAtual.exists) {
            throw new Error(
              "Outra migração já foi iniciada.",
            );
          }

          const registroAtual =
            validarRegistroProprietario(
              documentoAtual.data(),

              uid,
            );

          if (
            registroAtual.versaoPermissoes !==
              versaoAnterior ||

            !permissoesIguais(
              registroAtual.permissoes,

              administrador.permissoes,
            )
          ) {
            throw new Error(
              "Registro administrativo alterado durante a migração.",
            );
          }

          transacao.update(
            referenciaAdministrador,

            {
              permissoes: [
                ...TODAS_PERMISSOES,
              ],

              versaoPermissoes:
                versaoDestino,

              atualizadoEm:
                FieldValue.serverTimestamp(),
            },
          );

          transacao.create(
            referenciaMigracao,

            {
              uid,

              status: "pendente",

              versaoAnterior,

              versaoDestino,

              permissoesDestino: [
                ...TODAS_PERMISSOES,
              ],

              criadoEm:
                FieldValue.serverTimestamp(),

              atualizadoEm:
                FieldValue.serverTimestamp(),
            },
          );

          registrarAuditoriaEmTransacao(
            transacao,

            {
              categoria: "seguranca",

              modulo: "administradores",

              acao:
                "MIGRACAO_PERMISSOES_INICIADA",

              severidade: "aviso",

              status: "sucesso",

              origem: "backend",

              descricao:
                "Permissões do proprietário atualizadas no Firestore.",

              ator: {
                uid: null,

                perfil: "sistema",
              },

              entidade: {
                tipo: "administrador",

                id: uid,
              },

              contexto:
                contextoAuditoria,

              alteracoes: {
                camposAlterados: [
                  "permissoes",
                  "versaoPermissoes",
                ],
              },

              metadados: {
                total:
                  TODAS_PERMISSOES.length,
              },
            },
          );
        },
      );

      console.info(
        "Firestore atualizado com sucesso.",
      );
    } else {
      console.info(
        "Retomando migração pendente.",
      );
    }

    /* =====================================================
       ATUALIZAR CUSTOM CLAIMS

       Preserva outras claims existentes.
    ===================================================== */

    const contaAtual =
      await adminAuth.getUser(uid);

    const claimsAtuais =
      contaAtual.customClaims ?? {};

    if (
      contaAtual.disabled ||
      !contaAtual.emailVerified ||
      claimsAtuais.admin !== true ||
      claimsAtuais.cargo !== "super_admin" ||
      (
        claimsAtuais.versaoPermissoes !==
          versaoAnterior &&

        claimsAtuais.versaoPermissoes !==
          versaoDestino
      )
    ) {
      throw new Error(
        "Conta alterada durante a migração.",
      );
    }

    if (
      claimsAtuais.versaoPermissoes !==
      versaoDestino
    ) {
      await adminAuth.setCustomUserClaims(
        uid,

        {
          ...claimsAtuais,

          admin: true,

          cargo: "super_admin",

          versaoPermissoes:
            versaoDestino,
        },
      );
    }

    console.info(
      "Custom Claims sincronizadas.",
    );

    /* =====================================================
       VERIFICAR AUTHENTICATION
    ===================================================== */

    const contaFinal =
      await adminAuth.getUser(uid);

    if (
      contaFinal.disabled ||
      !contaFinal.emailVerified ||
      contaFinal.customClaims?.admin !== true ||
      contaFinal.customClaims?.cargo !==
        "super_admin" ||
      contaFinal.customClaims?.versaoPermissoes !==
        versaoDestino
    ) {
      throw new Error(
        "Falha na verificação final do Authentication.",
      );
    }

    /* =====================================================
       FINALIZAR MIGRAÇÃO E AUDITORIA
    ===================================================== */

    await adminDb.runTransaction(
      async (transacao: Transaction) => {
        const documentoFinal =
          await transacao.get(
            referenciaAdministrador,
          );

        const controleFinal =
          await transacao.get(
            referenciaMigracao,
          );

        const registroFinal =
          validarRegistroProprietario(
            documentoFinal.data(),

            uid,
          );

        const migracaoFinal =
          validarRegistroMigracao(
            controleFinal.data(),

            uid,
          );

        if (
          registroFinal.versaoPermissoes !==
            versaoDestino ||

          migracaoFinal.versaoDestino !==
            versaoDestino ||

          !permissoesIguais(
            registroFinal.permissoes,

            TODAS_PERMISSOES,
          )
        ) {
          throw new Error(
            "Falha na verificação final do Firestore.",
          );
        }

        if (
          migracaoFinal.status ===
          "concluida"
        ) {
          return;
        }

        transacao.update(
          referenciaMigracao,

          {
            status: "concluida",

            concluidoEm:
              FieldValue.serverTimestamp(),

            atualizadoEm:
              FieldValue.serverTimestamp(),
          },
        );

        registrarAuditoriaEmTransacao(
          transacao,

          {
            categoria: "seguranca",

            modulo: "administradores",

            acao:
              "MIGRACAO_PERMISSOES_CONCLUIDA",

            severidade: "info",

            status: "sucesso",

            origem: "backend",

            descricao:
              "Migração das permissões administrativas concluída.",

            ator: {
              uid: null,

              perfil: "sistema",
            },

            entidade: {
              tipo: "administrador",

              id: uid,
            },

            contexto:
              contextoAuditoria,

            metadados: {
              total:
                TODAS_PERMISSOES.length,
            },
          },
        );
      },
    );

    /* =====================================================
       RESULTADO FINAL
    ===================================================== */

    console.info(
      "\nMIGRAÇÃO CONCLUÍDA COM SUCESSO\n",
    );

    console.table({
      projeto: CONFIGURACAO.projeto,

      cargo: "super_admin",

      status: "ativo",

      permissoes:
        TODAS_PERMISSOES.length,

      versaoPermissoes:
        versaoDestino,

      firestore: "SINCRONIZADO",

      authentication: "SINCRONIZADO",

      auditoria: "REGISTRADA",
    });

    console.info(
      "\nEncerre a sessão administrativa e realize um novo login.",
    );
  } catch (erro: unknown) {
    /* =====================================================
       REGISTRAR FALHA DA MIGRAÇÃO
    ===================================================== */

    if (migracaoIniciada) {
      try {
        await registrarAuditoria({
          categoria: "seguranca",

          modulo: "administradores",

          acao:
            "MIGRACAO_PERMISSOES_FALHOU",

          severidade: "erro",

          status: "falha",

          origem: "backend",

          descricao:
            "Falha durante a migração das permissões administrativas.",

          ator: {
            uid: null,

            perfil: "sistema",
          },

          entidade: {
            tipo: "administrador",

            id: uid,
          },

          contexto:
            contextoAuditoria,

          erro: {
            codigo:
              "FALHA_MIGRACAO_PERMISSOES",

            mensagem:
              "Migração administrativa interrompida.",
          },
        });
      } catch {
        console.error(
          "FALHA_AUDITORIA_MIGRACAO",

          {
            requestId:
              contextoAuditoria.requestId,
          },
        );
      }
    }

    throw erro;
  } finally {
    await deleteApp(adminApp);
  }
}

/* =========================================================
   INICIALIZAÇÃO DO SCRIPT
========================================================= */

void executarMigracao().catch(
  (erro: unknown) => {
    console.error(
      "\nMIGRAÇÃO NÃO CONCLUÍDA",
    );

    console.error(
      erro instanceof Error
        ? erro.message
        : "Erro desconhecido.",
    );

    process.exitCode = 1;
  },
);
