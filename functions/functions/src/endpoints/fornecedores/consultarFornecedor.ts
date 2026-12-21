import {
  criarEndpoint,
} from "../../utils/criarEndpoint";

import {
  ErroApi,
} from "../../utils/respostaApi";

import {
  PERMISSOES,
} from "../../types/autenticacao";

import {
  consultarFornecedor as consultarFornecedorService,
  ErroFornecedor,
} from "../../services/fornecedorService";

/* =========================================================
   INNIGER - ENDPOINT DE CONSULTA DE FORNECEDOR

   Responsável por consultar individualmente um fornecedor
   cadastrado, mediante autorização administrativa.

   Compatível com múltiplos fornecedores.
========================================================= */

/* =========================================================
   TIPAGEM DO RESULTADO
========================================================= */

type ResultadoConsultaFornecedor = Awaited<
  ReturnType<typeof consultarFornecedorService>
>;

/* =========================================================
   VALIDAR DADOS DA REQUISIÇÃO
========================================================= */

function obterFornecedorId(dados: unknown): string {
  if (
    typeof dados !== "object" ||
    dados === null ||
    Array.isArray(dados)
  ) {
    throw new ErroApi(
      "DADOS_INVALIDOS",

      400,

      "Os dados da consulta são inválidos.",
    );
  }

  const entrada = dados as Record<string, unknown>;

  const camposPermitidos = [
    "fornecedorId",
  ];

  const possuiCamposInvalidos =
    Object.keys(entrada).some(
      (campo) => !camposPermitidos.includes(campo),
    );

  if (possuiCamposInvalidos) {
    throw new ErroApi(
      "DADOS_INVALIDOS",

      400,

      "A consulta possui campos não permitidos.",
    );
  }

  if (
    typeof entrada.fornecedorId !== "string" ||
    entrada.fornecedorId.trim().length === 0
  ) {
    throw new ErroApi(
      "DADOS_INVALIDOS",

      400,

      "O identificador do fornecedor é obrigatório.",
    );
  }

  return entrada.fornecedorId.trim();
}

/* =========================================================
   ENDPOINT
========================================================= */

export const consultarFornecedor =
  criarEndpoint<ResultadoConsultaFornecedor>({

    metodo: "POST",

    tamanhoMaximoBytes: 4 * 1024,

    /* =====================================================
       CONFIGURAÇÕES DE SEGURANÇA
    ===================================================== */

    protecao: {
      perfil: "administrador",

      permissoes: [
        PERMISSOES.FORNECEDORES_VISUALIZAR,
      ],

      politicaRateLimit:
        "operacaoAdministrativa",

      consumirTokenAppCheck: false,

      exigirAutenticacaoRecente: false,
    },

    /* =====================================================
       EXECUTAR CONSULTA
    ===================================================== */

    executar: async (contexto) => {
      try {

        /* =================================================
           VALIDAR IDENTIFICADOR
        ================================================= */

        const fornecedorId =
          obterFornecedorId(
            contexto.dados,
          );

        /* =================================================
           CONSULTAR FORNECEDOR

           A identidade administrativa é obtida
           exclusivamente do contexto autenticado.

           O serviço realiza a validação definitiva
           do identificador e revalida as permissões
           diretamente no Firestore.
        ================================================= */

        const fornecedor =
          await consultarFornecedorService(
            fornecedorId,

            contexto.autenticacao,
          );

        /* =================================================
           RETORNAR RESULTADO
        ================================================= */

        return {
          status: 200,

          mensagem:
            "Fornecedor consultado com sucesso.",

          dados: fornecedor,
        };

      } catch (erro: unknown) {

        /* =================================================
           TRATAR ERROS CONTROLADOS
        ================================================= */

        if (erro instanceof ErroFornecedor) {
          switch (erro.codigo) {

          /* ===============================================
             ERROS DE VALIDAÇÃO
          =============================================== */

          case "DADOS_INVALIDOS":
            throw new ErroApi(
              "DADOS_INVALIDOS",

              400,

              erro.message,
            );

          /* ===============================================
             ERROS DE AUTORIZAÇÃO
          =============================================== */

          case "ACESSO_NEGADO":
          case "PERMISSAO_INSUFICIENTE":
          case "PERMISSOES_DESATUALIZADAS":
            throw new ErroApi(
              "OPERACAO_NAO_PERMITIDA",

              403,

              "Você não possui autorização para consultar fornecedores.",
            );

          /* ===============================================
             FORNECEDOR NÃO ENCONTRADO
          =============================================== */

          case "FORNECEDOR_NAO_ENCONTRADO":
            throw new ErroApi(
              "RECURSO_NAO_ENCONTRADO",

              404,

              "Fornecedor não encontrado.",
            );

          /* ===============================================
             ERRO INTERNO CONTROLADO
          =============================================== */

          case "ERRO_INTERNO":
            throw new ErroApi(
              "ERRO_INTERNO",

              500,

              "Não foi possível consultar o fornecedor.",
            );
          }
        }

        /* =================================================
           ERROS INESPERADOS

           Encaminha o erro ao tratamento centralizado,
           sem expor informações internas ao frontend.
        ================================================= */

        throw erro;
      }
    },
  });