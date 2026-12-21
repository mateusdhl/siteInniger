import {
  criarEndpoint,
} from "../../utils/criarEndpoint";

import {
  ErroApi,
} from "../../utils/respostaApi";

import {
  PERMISSOES,
} from "../../types/autenticacao";

import type {
  ProdutoCadastrado,
} from "../../types/produto";

import {
  cadastrarProduto as cadastrarProdutoService,
  ErroProduto,
} from "../../services/produtoService";

/* =========================================================
   INNIGER - ENDPOINT DE CADASTRO DE PRODUTOS

   Responsável por receber solicitações administrativas
   e encaminhar os dados ao serviço seguro de produtos.
========================================================= */

export const cadastrarProduto =
  criarEndpoint<ProdutoCadastrado>({

    metodo: "POST",

    tamanhoMaximoBytes: 64 * 1024,

    /* =====================================================
       CONFIGURAÇÕES DE SEGURANÇA
    ===================================================== */

    protecao: {
      perfil: "administrador",

      permissoes: [
        PERMISSOES.PRODUTOS_CRIAR,
      ],

      politicaRateLimit:
        "operacaoAdministrativa",

      consumirTokenAppCheck: false,

      exigirAutenticacaoRecente: false,
    },

    /* =====================================================
       EXECUTAR CADASTRO
    ===================================================== */

    executar: async (contexto) => {
      try {
        /* =================================================
           CADASTRAR PRODUTO

           A identidade do administrador é obtida
           exclusivamente do contexto autenticado.

           Nenhum UID, cargo ou permissão enviado pelo
           frontend será utilizado para autorização.
        ================================================= */

        const produto =
          await cadastrarProdutoService(
            contexto.dados,

            contexto.autenticacao,
          );

        /* =================================================
           RETORNAR RESULTADO
        ================================================= */

        return {
          status: 201,

          mensagem:
            "Produto cadastrado com sucesso.",

          dados: produto,
        };

      } catch (erro: unknown) {

        /* =================================================
           TRATAR ERROS CONTROLADOS DO SERVIÇO
        ================================================= */

        if (erro instanceof ErroProduto) {
          switch (erro.codigo) {

          /* ===============================================
             ERROS DE VALIDAÇÃO
          =============================================== */

          case "DADOS_INVALIDOS":
          case "ORIGEM_NAO_PERMITIDA":
          case "MIDIA_NAO_DISPONIVEL":
          case "ESTOQUE_INICIAL_NAO_PERMITIDO":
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

              erro.message,
            );

          /* ===============================================
             CONFLITOS DE CADASTRO
          =============================================== */

          case "SKU_DUPLICADO":
          case "SLUG_DUPLICADO":
            throw new ErroApi(
              "CONFLITO",

              409,

              erro.message,
            );

          /* ===============================================
             ERRO INTERNO CONTROLADO
          =============================================== */

          case "ERRO_INTERNO":
            throw new ErroApi(
              "ERRO_INTERNO",

              500,

              "Não foi possível cadastrar o produto.",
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