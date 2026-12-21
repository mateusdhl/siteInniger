import { Timestamp } from "firebase-admin/firestore";

import {
  VERSAO_SCHEMA_FORNECEDOR,
  type Fornecedor,
} from "../types/fornecedor";

/* =========================================================
   CONFIGURAÇÕES DO CADASTRO LOCAL
========================================================= */

const PROJETO_LOCAL = "demo-inniger";

/*
 * Modo produção (manual, pelo proprietário, com credenciais próprias):
 *
 *   GOOGLE_CLOUD_PROJECT=inniger-32ce2 node lib/scripts/cadastrarFornecedorMiess.js \
 *     --producao inniger-32ce2            (simulação: nada é gravado)
 *   ... --producao inniger-32ce2 --confirmar   (grava)
 *
 * Sem --producao, o script só roda contra o emulador local.
 */

function argumento(nome: string): string | null {
  const i = process.argv.indexOf(`--${nome}`);
  return i >= 0 ? process.argv[i + 1] ?? null : null;
}

const PROJETO_PRODUCAO = argumento("producao")?.trim() || null;

const MODO_PRODUCAO = PROJETO_PRODUCAO !== null;

const CONFIRMADO = process.argv.includes("--confirmar");

const PROJETO = PROJETO_PRODUCAO ?? PROJETO_LOCAL;

const FORNECEDOR_ID = "miess";

const ADAPTADOR_ID = "miess-v1";

const RESPONSAVEL = "sistema:cadastro-local";

const DOMINIOS_PERMITIDOS = [
  "miess.com.br",
  "www.miess.com.br",
];

/* =========================================================
   SEGURANÇA DO AMBIENTE
========================================================= */

function validarAmbienteProducao(): void {
  if (
    !PROJETO_PRODUCAO ||
    !/^[a-z0-9-]{6,30}$/.test(PROJETO_PRODUCAO) ||
    PROJETO_PRODUCAO.startsWith("demo-")
  ) {
    throw new Error("Informe --producao <id-do-projeto> válido.");
  }

  const projetoAmbiente =
    process.env.GOOGLE_CLOUD_PROJECT ?? process.env.GCLOUD_PROJECT;

  if (projetoAmbiente !== PROJETO_PRODUCAO) {
    throw new Error(
      "GOOGLE_CLOUD_PROJECT deve ser igual ao valor de --producao.",
    );
  }

  if (
    process.env.FIRESTORE_EMULATOR_HOST ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST
  ) {
    throw new Error(
      "Remova as variáveis de emulador para usar o modo produção.",
    );
  }
}

function validarAmbiente(): void {
  if (MODO_PRODUCAO) {
    validarAmbienteProducao();

    return;
  }

  if (
    process.env.NODE_ENV === "production" ||
    process.env.K_SERVICE ||
    process.env.FUNCTION_TARGET
  ) {
    throw new Error(
      "Execução proibida em ambiente de produção.",
    );
  }

  if (
    process.env.GCLOUD_PROJECT !== PROJETO_LOCAL
  ) {
    throw new Error(
      "O projeto deve ser demo-inniger.",
    );
  }

  if (
    process.env.GOOGLE_CLOUD_PROJECT &&
    process.env.GOOGLE_CLOUD_PROJECT !== PROJETO_LOCAL
  ) {
    throw new Error(
      "Conflito na identificação do projeto.",
    );
  }

  if (
    process.env.FIREBASE_AUTH_EMULATOR_HOST !==
    "127.0.0.1:9099"
  ) {
    throw new Error(
      "Emulador Authentication inválido.",
    );
  }

  if (
    process.env.FIRESTORE_EMULATOR_HOST !==
    "127.0.0.1:8080"
  ) {
    throw new Error(
      "Emulador Firestore inválido.",
    );
  }

  if (process.env.FIREBASE_CONFIG) {
    throw new Error(
      "Configuração Firebase externa não permitida.",
    );
  }

  process.env.NODE_ENV = "development";
}

/* =========================================================
   CONSTRUIR FORNECEDOR
========================================================= */

function construirFornecedor(): Fornecedor {
  const agora = Timestamp.now();

  return {
    id: FORNECEDOR_ID,

    versaoSchema: VERSAO_SCHEMA_FORNECEDOR,

    versao: 1,

    status: "ativo",

    /* =====================================================
       IDENTIFICAÇÃO
    ===================================================== */

    identificacao: {
      nomeFantasia: "Miess",

      razaoSocial: null,

      cnpj: null,

      inscricaoEstadual: null,

      tipo: "outro",

      site: "https://www.miess.com.br",

      descricao: null,
    },

    /* =====================================================
       CONTATO COMERCIAL
    ===================================================== */

    contato: {
      responsavel: null,

      email: null,

      telefone: null,

      whatsapp: null,

      emailPedidos: null,

      emailFinanceiro: null,
    },

    /* =====================================================
       ENDEREÇO
    ===================================================== */

    endereco: null,

    /* =====================================================
       CONDIÇÕES COMERCIAIS
    ===================================================== */

    condicoesComerciais: {
      moeda: "BRL",

      pedidoMinimoCentavos: null,

      quantidadeMinimaPedido: null,

      formasPagamento: [],

      prazoPagamentoDias: null,

      descontoPadraoPontosBase: null,

      aceitaDevolucao: null,

      prazoDevolucaoDias: null,

      observacoes: null,
    },

    /* =====================================================
       LOGÍSTICA
    ===================================================== */

    logistica: {
      modalidades: [],

      prazoMinimoPreparacaoDias: null,

      prazoMaximoPreparacaoDias: null,

      entregaDiretaCliente: null,

      embalagemDiscreta: null,

      embalagemPersonalizada: null,

      permiteRetirada: null,

      possuiRastreamento: null,

      transportadoras: [],

      regioesAtendidas: [],

      observacoes: null,
    },

    /* =====================================================
       CONFIGURAÇÃO DE IMPORTAÇÃO
    ===================================================== */

    importacao: {
      habilitada: true,

      adaptadorId: ADAPTADOR_ID,

      tiposIntegracao: [
        "manual",
        "url",
      ],

      dominiosPermitidos: [
        ...DOMINIOS_PERMITIDOS,
      ],

      permiteImportacaoImagens: false,

      permiteImportacaoDescricoes: false,

      permiteImportacaoPrecos: true,

      permiteImportacaoEstoque: false,

      requerAutenticacaoExterna: false,
    },

    /* =====================================================
       CONFIGURAÇÃO DE SINCRONIZAÇÃO
    ===================================================== */

    sincronizacao: {
      habilitada: false,

      intervaloMinutos: null,

      atualizarPrecosFornecedor: false,

      atualizarDisponibilidadeFornecedor: false,

      atualizarEstoqueFornecedor: false,

      detectarAlteracoesConteudo: false,

      detectarAlteracoesImagens: false,
    },

    /* =====================================================
       CONTROLE DE SINCRONIZAÇÃO
    ===================================================== */

    controleSincronizacao: {
      status: "pendente",

      ultimaTentativaEm: null,

      ultimaSincronizacaoEm: null,

      proximaSincronizacaoEm: null,

      falhasConsecutivas: 0,

      ultimoCodigoErro: null,
    },

    /* =====================================================
       AUTORIZAÇÃO DE CONTEÚDO
    ===================================================== */

    autorizacaoConteudo: {
      imagens: "pendente",

      descricoes: "pendente",

      videos: "pendente",

      referenciaAutorizacao: null,

      observacoes:
        "Autorização comercial de conteúdo ainda não verificada.",

      verificadoPor: null,

      verificadoEm: null,
    },

    /* =====================================================
       CONTROLE ADMINISTRATIVO
    ===================================================== */

    observacoesInternas:
      MODO_PRODUCAO
        ? "Fornecedor cadastrado pelo proprietário para importação por URL. Imagens e descrições dependem de autorização comercial."
        : "Fornecedor cadastrado exclusivamente para testes locais de integração.",

    criadoPor: RESPONSAVEL,

    atualizadoPor: RESPONSAVEL,

    criadoEm: agora,

    atualizadoEm: agora,
  };
}

/* =========================================================
   CADASTRAR FORNECEDOR
========================================================= */

async function cadastrarFornecedorMiess(): Promise<void> {
  validarAmbiente();

  console.info(`[Inniger] Projeto: ${PROJETO}`);

  if (MODO_PRODUCAO && !CONFIRMADO) {
    console.info(
      "[Inniger] Simulação: nada foi alterado. Repita com --confirmar para cadastrar o fornecedor Miess.",
    );

    return;
  }

  /*
   * A inicialização do Firebase Admin acontece somente
   * depois da validação do ambiente.
   */

  const {
    adminApp,
    adminDb,
  } = await import("../config/firebaseAdmin.js");

  const {
    criarContextoAuditoria,
    registrarAuditoriaEmTransacao,
  } = await import("../services/auditoriaService.js");

  if (
    adminApp.options.projectId !== PROJETO &&
    !(MODO_PRODUCAO && adminApp.options.projectId === undefined)
  ) {
    throw new Error(
      "Firebase Admin conectado a um projeto não autorizado.",
    );
  }

  const colecaoFornecedores =
    adminDb.collection("fornecedores");

  const referenciaFornecedor =
    colecaoFornecedores.doc(FORNECEDOR_ID);

  const fornecedor =
    construirFornecedor();

  const contextoAuditoria =
    criarContextoAuditoria();

  /* =======================================================
     TRANSAÇÃO ATÔMICA
  ======================================================= */

  const resultado =
    await adminDb.runTransaction(
      async (transacao) => {
        const documento =
          await transacao.get(
            referenciaFornecedor,
          );

        if (documento.exists) {
          return "existente" as const;
        }

        const fornecedoresMesmoDominio =
          await transacao.get(
            colecaoFornecedores.where(
              "importacao.dominiosPermitidos",
              "array-contains-any",
              DOMINIOS_PERMITIDOS,
            ),
          );

        if (!fornecedoresMesmoDominio.empty) {
          throw new Error(
            "Já existe um fornecedor associado aos domínios da Miess.",
          );
        }

        /* =================================================
           PERSISTIR FORNECEDOR
        ================================================= */

        transacao.create(
          referenciaFornecedor,
          fornecedor,
        );

        /* =================================================
           REGISTRAR AUDITORIA
        ================================================= */

        registrarAuditoriaEmTransacao(
          transacao,
          {
            categoria: "auditoria",

            modulo: "integracoes",

            acao: "CONFIGURACAO_ALTERADA",

            severidade: "info",

            status: "sucesso",

            origem: "backend",

            descricao:
              MODO_PRODUCAO
                ? "Cadastro inicial do fornecedor Miess em produção."
                : "Cadastro inicial do fornecedor Miess no ambiente local.",

            ator: {
              uid: null,

              perfil: "sistema",
            },

            contexto: contextoAuditoria,

            entidade: {
              tipo: "fornecedor",

              id: FORNECEDOR_ID,
            },

            alteracoes: {
              camposAlterados: [
                "identificacao",
                "status",
                "importacao",
                "autorizacaoConteudo",
              ],

              depois: {
                nomeFantasia: "Miess",

                status: "ativo",

                importacaoHabilitada: true,

                adaptadorId: ADAPTADOR_ID,

                dominiosPermitidos: [
                  ...DOMINIOS_PERMITIDOS,
                ],

                autorizacaoImagens: "pendente",

                autorizacaoDescricoes: "pendente",
              },
            },

            metadados: {
              projeto: PROJETO,

              ambienteLocal: !MODO_PRODUCAO,

              operacao:
                "CADASTRO_INICIAL_FORNECEDOR",
            },
          },
        );

        return "cadastrado" as const;
      },
    );

  /* =======================================================
     RESULTADO
  ======================================================= */

  if (resultado === "existente") {
    console.info(
      "[Inniger] O fornecedor Miess já está cadastrado.",
    );

    console.info(
      "[Inniger] Nenhuma alteração foi realizada.",
    );

    return;
  }

  console.info(
    "[Inniger] Fornecedor cadastrado com sucesso.",
  );

  console.info({
    projeto: PROJETO,

    colecao: "fornecedores",

    fornecedorId: FORNECEDOR_ID,

    nome: "Miess",

    status: "ativo",

    adaptador: ADAPTADOR_ID,

    importacaoHabilitada: true,

    auditoriaRegistrada: true,
  });
}

/* =========================================================
   EXECUÇÃO
========================================================= */

void cadastrarFornecedorMiess().catch(
  (erro: unknown) => {
    const mensagem =
      erro instanceof Error
        ? erro.message
        : "Erro desconhecido.";

    console.error(
      "[Inniger] Falha no cadastro do fornecedor:",
      mensagem,
    );

    process.exitCode = 1;
  },
);