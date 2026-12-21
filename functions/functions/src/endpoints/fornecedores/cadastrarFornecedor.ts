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
  FornecedorCadastrado,
} from "../../types/fornecedor";

import {
  cadastrarFornecedor as cadastrarFornecedorService,
  ErroFornecedor,
} from "../../services/fornecedorService";

/* =========================================================
   INNIGER - ENDPOINT DE CADASTRO DE FORNECEDORES

   Responsável por receber solicitações administrativas
   de cadastro de novos fornecedores.

   O endpoint é genérico e não possui dependência
   de fornecedores ou plataformas específicas.
========================================================= */

export const cadastrarFornecedor =
  criarEndpoint<FornecedorCadastrado>({

    metodo: "POST",

    tamanhoMaximoBytes: 64 * 1024,

    /* =====================================================
       CONFIGURAÇÕES DE SEGURANÇA
    ===================================================== */

    protecao: {
      perfil: "administrador",

      permissoes: [
        PERMISSOES.FORNECEDORES_CRIAR,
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
           CADASTRAR FORNECEDOR

           A identidade do administrador é obtida
           exclusivamente do contexto autenticado.

           Nenhum UID, cargo ou permissão informado
           pelo frontend será utilizado para autorização.

           O serviço é responsável pela validação dos
           dados, persistência e auditoria da operação.
        ================================================= */

        const fornecedor =
          await cadastrarFornecedorService(
            contexto.dados,

            contexto.autenticacao,
          );

        /* =================================================
           RETORNAR RESULTADO
        ================================================= */

        return {
          status: 201,

          mensagem:
            "Fornecedor cadastrado com sucesso.",

          dados: fornecedor,
        };

      } catch (erro: unknown) {

        /* =================================================
           TRATAR ERROS CONTROLADOS DO SERVIÇO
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

              "Você não possui autorização para cadastrar fornecedores.",
            );

          /* ===============================================
             FORNECEDOR DUPLICADO
          =============================================== */

          case "CNPJ_DUPLICADO":
            throw new ErroApi(
              "CONFLITO",

              409,

              "Já existe um fornecedor cadastrado com este CNPJ.",
            );

          /* ===============================================
             RECURSO NÃO ENCONTRADO
          =============================================== */

          case "FORNECEDOR_NAO_ENCONTRADO":
            throw new ErroApi(
              "RECURSO_NAO_ENCONTRADO",

              404,

              "Fornecedor não encontrado.",
            );

          /* ===============================================
             CONFLITO DE VERSÃO
          =============================================== */

          case "VERSAO_DESATUALIZADA":
            throw new ErroApi(
              "CONFLITO",

              409,

              "Os dados do fornecedor foram atualizados. Tente novamente.",
            );

          /* ===============================================
             ERRO INTERNO CONTROLADO
          =============================================== */

          case "ERRO_INTERNO":
            throw new ErroApi(
              "ERRO_INTERNO",

              500,

              "Não foi possível cadastrar o fornecedor.",
            );
          }
        }

        /* =================================================
           ERROS INESPERADOS

           Encaminha o erro para o tratamento centralizado
           da API, sem retornar detalhes internos diretamente
           ao frontend.
        ================================================= */

        throw erro;
      }
    },
  });