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
  confirmarCadastroImportado as confirmarCadastroImportadoService,

  ErroConfirmacaoImportacao,

  type ProdutoImportadoCadastrado,
} from "../../services/confirmacaoImportacaoService";

/* =========================================================
   INNIGER - ENDPOINT DE CONFIRMAÇÃO DE PRODUTO IMPORTADO

   Responsabilidades:

   - Receber solicitações administrativas.
   - Exigir autenticação e autorização.
   - Exigir as permissões de importação e cadastro.
   - Aplicar proteção contra abuso.
   - Encaminhar os dados ao serviço de confirmação.
   - Padronizar as respostas HTTP.
   - Impedir a exposição de informações internas.

   A persistência, a validação dos dados e a auditoria
   transacional são responsabilidades do serviço.
========================================================= */

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const CONFIGURACAO = Object.freeze({
  tamanhoMaximoBytes: 64 * 1024,
});

/* =========================================================
   TRATAMENTO DE ERROS CONTROLADOS

   Converte os erros do serviço em respostas
   padronizadas da API.
========================================================= */

function tratarErroConfirmacao(
  erro: ErroConfirmacaoImportacao,
): never {
  switch (erro.codigo) {

  /* =====================================================
     ERROS DE VALIDAÇÃO
  ===================================================== */

  case "DADOS_INVALIDOS":
  case "REVISAO_NAO_CONFIRMADA":
  case "MIDIAS_NAO_IMPLEMENTADAS":
  case "ESTOQUE_INICIAL_NAO_PERMITIDO":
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

      erro.message,
    );

  /* =====================================================
     IMPORTAÇÃO NÃO ENCONTRADA

     Não informa se a importação existe, mas pertence
     a outro administrador.
  ===================================================== */

  case "IMPORTACAO_NAO_ENCONTRADA":
    throw new ErroApi(
      "RECURSO_NAO_ENCONTRADO",

      404,

      "Importação não encontrada.",
    );

  /* =====================================================
     CONFLITOS DE ESTADO DA IMPORTAÇÃO
  ===================================================== */

  case "IMPORTACAO_INDISPONIVEL":
  case "IMPORTACAO_EXPIRADA":
  case "IMPORTACAO_CONSUMIDA":
  case "VERSAO_DESATUALIZADA":
  case "FORNECEDOR_INDISPONIVEL":
    throw new ErroApi(
      "CONFLITO",

      409,

      erro.message,
    );

  /* =====================================================
     VARIAÇÕES NÃO IMPLEMENTADAS

     Pode representar uma solicitação inválida ou
     um conflito com o estado da importação persistida.
  ===================================================== */

  case "VARIACOES_NAO_IMPLEMENTADAS":
    if (erro.statusHttp === 409) {
      throw new ErroApi(
        "CONFLITO",

        409,

        erro.message,
      );
    }

    throw new ErroApi(
      "DADOS_INVALIDOS",

      400,

      erro.message,
    );

  /* =====================================================
     DUPLICIDADES
  ===================================================== */

  case "SKU_DUPLICADO":
  case "SLUG_DUPLICADO":
  case "PRODUTO_EXTERNO_DUPLICADO":
    throw new ErroApi(
      "CONFLITO",

      409,

      erro.message,
    );

  /* =====================================================
     ERROS INTERNOS

     Não retorna detalhes técnicos, caminhos internos,
     informações do Firestore ou stack traces.
  ===================================================== */

  case "ERRO_INTERNO":
    throw new ErroApi(
      "ERRO_INTERNO",

      500,

      "Não foi possível confirmar o cadastro importado. Verifique o estado da importação antes de tentar novamente.",
    );

  /* =====================================================
     PROTEÇÃO CONTRA ERROS NÃO MAPEADOS
  ===================================================== */

  default:
    throw new ErroApi(
      "ERRO_INTERNO",

      500,

      "Não foi possível confirmar o cadastro importado.",
    );
  }
}

/* =========================================================
   ENDPOINT DE CONFIRMAÇÃO
========================================================= */

export const confirmarCadastroImportado =
  criarEndpoint<ProdutoImportadoCadastrado>({

    /* =====================================================
       MÉTODO HTTP
    ===================================================== */

    metodo: "POST",

    /* =====================================================
       LIMITE DO CORPO DA REQUISIÇÃO
    ===================================================== */

    tamanhoMaximoBytes:
      CONFIGURACAO.tamanhoMaximoBytes,

    /* =====================================================
       CONFIGURAÇÕES DE SEGURANÇA

       O administrador deverá possuir simultaneamente
       as permissões de importar e criar produtos.
    ===================================================== */

    protecao: {
      perfil: "administrador",

      permissoes: [
        PERMISSOES.PRODUTOS_IMPORTAR,

        PERMISSOES.PRODUTOS_CRIAR,
      ],

      politicaRateLimit:
        "operacaoAdministrativa",

      consumirTokenAppCheck: false,

      exigirAutenticacaoRecente: false,
    },

    /* =====================================================
       EXECUTAR CONFIRMAÇÃO
    ===================================================== */

    executar: async (contexto) => {
      try {

        /* =================================================
           OBTER IDENTIDADE AUTENTICADA

           A identidade é obtida exclusivamente
           do contexto produzido pelo backend.
        ================================================= */

        const autenticacao =
          contexto.autenticacao;

        const usuario =
          autenticacao.usuario;

        /* =================================================
           VALIDAR PERFIL ADMINISTRATIVO
        ================================================= */

        if (
          usuario.perfil !== "administrador" ||

          !usuario.emailVerificado
        ) {
          throw new ErroApi(
            "OPERACAO_NAO_PERMITIDA",

            403,

            "Acesso administrativo não autorizado.",
          );
        }

        /* =================================================
           VALIDAR APP CHECK
        ================================================= */

        if (!autenticacao.appCheckValidado) {
          throw new ErroApi(
            "OPERACAO_NAO_PERMITIDA",

            403,

            "Não foi possível validar a origem da requisição.",
          );
        }

        /* =================================================
           VALIDAR PERMISSÕES

           Defesa adicional antes de encaminhar
           a solicitação ao serviço transacional.
        ================================================= */

        const possuiPermissoes = [
          PERMISSOES.PRODUTOS_IMPORTAR,

          PERMISSOES.PRODUTOS_CRIAR,
        ].every(
          (permissao) =>
            usuario.permissoes.includes(
              permissao,
            ),
        );

        if (!possuiPermissoes) {
          throw new ErroApi(
            "OPERACAO_NAO_PERMITIDA",

            403,

            "Você não possui permissão para confirmar o cadastro importado.",
          );
        }

        /* =================================================
           EXECUTAR SERVIÇO DE CONFIRMAÇÃO

           O serviço será responsável por:

           - Validar os dados revisados.
           - Revalidar o administrador.
           - Verificar a propriedade da importação.
           - Verificar a versão e a expiração.
           - Verificar o fornecedor.
           - Impedir duplicidades.
           - Impedir reutilização da importação.
           - Criar o produto como rascunho.
           - Registrar a auditoria.

           Nenhuma gravação é realizada diretamente
           por este endpoint.
        ================================================= */

        const produto =
          await confirmarCadastroImportadoService(
            contexto.dados,

            autenticacao,
          );

        /* =================================================
           RETORNAR RESPOSTA DE SUCESSO

           HTTP 201 - Created

           A resposta somente será retornada após
           a conclusão do serviço de confirmação.
        ================================================= */

        return {
          status: 201,

          mensagem:
            "Produto importado cadastrado com sucesso como rascunho.",

          dados: produto,
        };

      } catch (erro: unknown) {

        /* =================================================
           TRATAR ERROS CONTROLADOS DO SERVIÇO
        ================================================= */

        if (
          erro instanceof
            ErroConfirmacaoImportacao
        ) {
          tratarErroConfirmacao(erro);
        }

        /* =================================================
           PRESERVAR ERROS PADRONIZADOS DA API
        ================================================= */

        if (erro instanceof ErroApi) {
          throw erro;
        }

        /* =================================================
           ERROS INESPERADOS

           Encaminha ao tratamento centralizado da API.

           Não registra o corpo da requisição,
           tokens, credenciais ou dados sensíveis.
        ================================================= */

        throw erro;
      }
    },
  });