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
  listarFornecedores as listarFornecedoresService,
  ErroFornecedor,
} from "../../services/fornecedorService";

/* =========================================================
   INNIGER - ENDPOINT DE LISTAGEM DE FORNECEDORES

   Responsável por disponibilizar os fornecedores
   cadastrados para administradores autorizados.

   Suporta paginação, filtros por status e controle
   de acesso administrativo.
========================================================= */

/* =========================================================
   TIPAGEM DO RESULTADO
========================================================= */

type ResultadoListagemFornecedores = Awaited<
  ReturnType<typeof listarFornecedoresService>
>;

/* =========================================================
   ENDPOINT
========================================================= */

export const listarFornecedores =
  criarEndpoint<ResultadoListagemFornecedores>({

    metodo: "POST",

    tamanhoMaximoBytes: 8 * 1024,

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
           LISTAR FORNECEDORES

           Os filtros recebidos são validados pelo serviço.

           A identidade e as permissões do administrador
           são obtidas exclusivamente do contexto
           autenticado.
        ================================================= */

        const resultado =
          await listarFornecedoresService(
            contexto.dados,

            contexto.autenticacao,
          );

        /* =================================================
           RETORNAR RESULTADO
        ================================================= */

        return {
          status: 200,

          mensagem:
            "Fornecedores consultados com sucesso.",

          dados: resultado,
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

              "Você não possui autorização para visualizar fornecedores.",
            );

          /* ===============================================
             ERRO INTERNO CONTROLADO
          =============================================== */

          case "ERRO_INTERNO":
            throw new ErroApi(
              "ERRO_INTERNO",

              500,

              "Não foi possível consultar os fornecedores.",
            );
          }
        }

        /* =================================================
           ERROS INESPERADOS

           Encaminha o erro para o tratamento centralizado
           da API, sem expor informações internas.
        ================================================= */

        throw erro;
      }
    },
  });