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
  atualizarFornecedor as atualizarFornecedorService,
  ErroFornecedor,
} from "../../services/fornecedorService";

/* =========================================================
   INNIGER - ENDPOINT DE ATUALIZAÇÃO DE FORNECEDORES

   Responsabilidades:

   - Receber solicitações administrativas.
   - Exigir permissão de edição de fornecedores.
   - Aplicar proteção contra abuso.
   - Encaminhar os dados ao serviço de fornecedores.
   - Respeitar o controle de versões.
   - Padronizar as respostas HTTP.
   - Impedir a exposição de informações internas.

   A validação, persistência e auditoria transacional
   são responsabilidades do serviço de fornecedores.
========================================================= */

/* =========================================================
   TIPAGEM DO RESULTADO
========================================================= */

type ResultadoAtualizacaoFornecedor = Awaited<
  ReturnType<typeof atualizarFornecedorService>
>;

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const CONFIGURACAO = Object.freeze({
  tamanhoMaximoBytes: 64 * 1024,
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

      "Você não possui autorização para editar fornecedores.",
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
     CNPJ DUPLICADO
  ===================================================== */

  case "CNPJ_DUPLICADO":
    throw new ErroApi(
      "CONFLITO",

      409,

      "Já existe um fornecedor cadastrado com este CNPJ.",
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

      "Não foi possível atualizar o fornecedor.",
    );
  }
}

/* =========================================================
   ENDPOINT DE ATUALIZAÇÃO
========================================================= */

export const atualizarFornecedor =
  criarEndpoint<ResultadoAtualizacaoFornecedor>({

    metodo: "POST",

    tamanhoMaximoBytes:
      CONFIGURACAO.tamanhoMaximoBytes,

    /* =====================================================
       CONFIGURAÇÕES DE SEGURANÇA
    ===================================================== */

    protecao: {
      perfil: "administrador",

      permissoes: [
        PERMISSOES.FORNECEDORES_EDITAR,
      ],

      politicaRateLimit:
        "operacaoAdministrativa",

      consumirTokenAppCheck: false,

      exigirAutenticacaoRecente: false,
    },

    /* =====================================================
       EXECUTAR ATUALIZAÇÃO
    ===================================================== */

    executar: async (contexto) => {
      try {

        /* =================================================
           ATUALIZAR FORNECEDOR

           O serviço recebe:

           - Identificador do fornecedor.
           - Versão esperada do documento.
           - Dados cadastrais autorizados.
           - Contexto administrativo autenticado.

           A identidade do administrador nunca será
           obtida diretamente dos dados enviados
           pelo frontend.
        ================================================= */

        const resultado =
          await atualizarFornecedorService(
            contexto.dados,

            contexto.autenticacao,
          );

        /* =================================================
           RETORNAR RESULTADO
        ================================================= */

        return {
          status: 200,

          mensagem:
            "Fornecedor atualizado com sucesso.",

          dados: resultado,
        };

      } catch (erro: unknown) {

        /* =================================================
           TRATAR ERROS CONHECIDOS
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