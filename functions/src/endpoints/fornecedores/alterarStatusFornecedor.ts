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
  alterarStatusFornecedor as alterarStatusFornecedorService,
  ErroFornecedor,
} from "../../services/fornecedorService";

/* =========================================================
   INNIGER - ENDPOINT DE ALTERAÇÃO DE STATUS DO FORNECEDOR

   Responsabilidades:

   - Controlar o acesso administrativo.
   - Exigir permissão de gerenciamento de fornecedores.
   - Encaminhar a solicitação ao serviço responsável.
   - Respeitar o controle de versões.
   - Preservar a auditoria das alterações.
   - Impedir a exposição de informações internas.
   - Suportar múltiplos fornecedores.
========================================================= */

/* =========================================================
   TIPAGEM DO RESULTADO
========================================================= */

type ResultadoAlteracaoStatusFornecedor = Awaited<
  ReturnType<typeof alterarStatusFornecedorService>
>;

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const CONFIGURACAO = Object.freeze({
  tamanhoMaximoBytes: 8 * 1024,
});

/* =========================================================
   TRATAMENTO DE ERROS CONTROLADOS
========================================================= */

function tratarErroFornecedor(
  erro: ErroFornecedor,
): never {
  switch (erro.codigo) {

  /* =====================================================
     ERROS DE VALIDAÇÃO
  ===================================================== */

  case "DADOS_INVALIDOS":
    throw new ErroApi(
      "DADOS_INVALIDOS",

      400,

      erro.message,
    );

  /* =====================================================
     ERROS DE AUTORIZAÇÃO
  ===================================================== */

  case "ACESSO_NEGADO":
  case "PERMISSAO_INSUFICIENTE":
  case "PERMISSOES_DESATUALIZADAS":
    throw new ErroApi(
      "OPERACAO_NAO_PERMITIDA",

      403,

      "Você não possui autorização para alterar o status de fornecedores.",
    );

  /* =====================================================
     FORNECEDOR NÃO ENCONTRADO
  ===================================================== */

  case "FORNECEDOR_NAO_ENCONTRADO":
    throw new ErroApi(
      "RECURSO_NAO_ENCONTRADO",

      404,

      "Fornecedor não encontrado.",
    );

  /* =====================================================
     CONFLITO DE VERSÃO
  ===================================================== */

  case "VERSAO_DESATUALIZADA":
    throw new ErroApi(
      "CONFLITO",

      409,

      "O fornecedor foi alterado. Atualize os dados antes de tentar novamente.",
    );

  /* =====================================================
     ERROS INTERNOS
  ===================================================== */

  case "ERRO_INTERNO":
  default:
    throw new ErroApi(
      "ERRO_INTERNO",

      500,

      "Não foi possível alterar o status do fornecedor.",
    );
  }
}

/* =========================================================
   ENDPOINT DE ALTERAÇÃO DE STATUS
========================================================= */

export const alterarStatusFornecedor =
  criarEndpoint<ResultadoAlteracaoStatusFornecedor>({

    metodo: "POST",

    tamanhoMaximoBytes:
      CONFIGURACAO.tamanhoMaximoBytes,

    /* =====================================================
       CONFIGURAÇÕES DE SEGURANÇA
    ===================================================== */

    protecao: {
      perfil: "administrador",

      permissoes: [
        PERMISSOES.FORNECEDORES_GERENCIAR,
      ],

      politicaRateLimit:
        "operacaoAdministrativa",

      consumirTokenAppCheck: false,

      exigirAutenticacaoRecente: true,
    },

    /* =====================================================
       EXECUTAR ALTERAÇÃO DE STATUS
    ===================================================== */

    executar: async (contexto) => {
      try {

        /* =================================================
           ALTERAR STATUS DO FORNECEDOR

           Dados esperados pelo serviço:

           - fornecedorId
           - versaoEsperada
           - status
           - motivo

           A identidade do administrador é obtida
           exclusivamente do contexto autenticado.

           O serviço realiza a validação dos dados,
           revalidação das permissões, controle de
           versão e persistência transacional.
        ================================================= */

        const resultado =
          await alterarStatusFornecedorService(
            contexto.dados,

            contexto.autenticacao,
          );

        /* =================================================
           RETORNAR RESULTADO
        ================================================= */

        return {
          status: 200,

          mensagem:
            "Solicitação de alteração de status processada com sucesso.",

          dados: resultado,
        };

      } catch (erro: unknown) {

        /* =================================================
           TRATAR ERROS CONTROLADOS
        ================================================= */

        if (erro instanceof ErroFornecedor) {
          tratarErroFornecedor(erro);
        }

        /* =================================================
           ERROS INESPERADOS

           Encaminhados ao tratamento centralizado
           da API, sem exposição de informações
           internas ao frontend.
        ================================================= */

        throw erro;
      }
    },
  });