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
  atualizarImportacaoFornecedor as atualizarImportacaoFornecedorService,
  ErroFornecedor,
} from "../../services/fornecedorService";

/* =========================================================
   INNIGER - ENDPOINT DE CONFIGURAÇÃO DE IMPORTAÇÃO

   Responsabilidades:

   - Controlar o acesso administrativo.
   - Exigir permissão específica de integração.
   - Configurar importação individual por fornecedor.
   - Preservar a validação dos adaptadores.
   - Preservar a validação dos domínios autorizados.
   - Respeitar o controle de versões.
   - Preservar a auditoria transacional.
   - Impedir a exposição de informações internas.

   Este endpoint não possui dependência de nenhum
   fornecedor específico.
========================================================= */

/* =========================================================
   TIPAGEM DO RESULTADO
========================================================= */

type ResultadoAtualizacaoImportacaoFornecedor = Awaited<
  ReturnType<typeof atualizarImportacaoFornecedorService>
>;

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const CONFIGURACAO = Object.freeze({
  tamanhoMaximoBytes: 16 * 1024,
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

      "Você não possui autorização para configurar integrações de fornecedores.",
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

      "Não foi possível atualizar a configuração de importação.",
    );
  }
}

/* =========================================================
   ENDPOINT DE CONFIGURAÇÃO DE IMPORTAÇÃO
========================================================= */

export const atualizarImportacaoFornecedor =
  criarEndpoint<ResultadoAtualizacaoImportacaoFornecedor>({

    metodo: "POST",

    tamanhoMaximoBytes:
      CONFIGURACAO.tamanhoMaximoBytes,

    /* =====================================================
       CONFIGURAÇÕES DE SEGURANÇA
    ===================================================== */

    protecao: {
      perfil: "administrador",

      permissoes: [
        PERMISSOES.FORNECEDORES_CONFIGURAR_INTEGRACAO,
      ],

      politicaRateLimit:
        "operacaoAdministrativa",

      consumirTokenAppCheck: false,

      exigirAutenticacaoRecente: true,
    },

    /* =====================================================
       EXECUTAR ATUALIZAÇÃO
    ===================================================== */

    executar: async (contexto) => {
      try {

        /* =================================================
           ATUALIZAR CONFIGURAÇÃO DE IMPORTAÇÃO

           Dados esperados pelo serviço:

           - fornecedorId
           - versaoEsperada
           - configuracao

           A identidade administrativa é obtida
           exclusivamente do contexto autenticado.

           O serviço é responsável por:

           - Validar os dados recebidos.
           - Revalidar as permissões administrativas.
           - Validar o adaptador selecionado.
           - Validar os domínios autorizados.
           - Controlar a versão do documento.
           - Persistir as alterações.
           - Registrar a auditoria na mesma transação.
        ================================================= */

        const resultado =
          await atualizarImportacaoFornecedorService(
            contexto.dados,

            contexto.autenticacao,
          );

        /* =================================================
           RETORNAR RESULTADO
        ================================================= */

        return {
          status: 200,

          mensagem:
            "Configuração de importação atualizada com sucesso.",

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