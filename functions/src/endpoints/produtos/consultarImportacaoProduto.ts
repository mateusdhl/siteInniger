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
  ResultadoImportacaoProdutoApi,
} from "../../types/importacaoProduto";

import {
  ErroServicoImportacao,
} from "../../services/importacaoProdutoService";

import {
  consultarImportacaoProduto as consultarImportacaoProdutoService,
} from "../../services/persistenciaImportacaoService";

/* =========================================================
   INNIGER — ENDPOINT DE CONSULTA DE IMPORTAÇÃO

   Responsabilidades:
   - Receber consultas administrativas.
   - Validar o identificador da importação.
   - Aplicar as proteções centrais da API.
   - Consultar os dados persistidos.
   - Retornar informações para revisão administrativa.
   - Proteger informações internas.

   Não realiza:
   - Novas requisições ao fornecedor.
   - Nova extração de produtos.
   - Cadastro automático de produtos.
   - Publicação de produtos.
   - Alteração de preços.
   - Alteração de estoque.
   - Download de imagens.
========================================================= */

/* =========================================================
   CONFIGURAÇÕES DO ENDPOINT
========================================================= */

const CONFIGURACAO_ENDPOINT = Object.freeze({
  tamanhoMaximoBytes: 2 * 1024,

  maximoCaracteresId: 128,
});

/* =========================================================
   CONTRATO DA SOLICITAÇÃO
========================================================= */

interface SolicitarConsultaImportacao {
  readonly importacaoId: string;
}

/* =========================================================
   VALIDAR SOLICITAÇÃO

   Permite exclusivamente o identificador da importação.

   Não permite que o frontend informe:
   - Identidade de outro administrador.
   - Permissões administrativas.
   - Configurações do fornecedor.
   - Status da importação.
   - Dados internos do processamento.
========================================================= */

function validarSolicitacao(
  dados: unknown,
): SolicitarConsultaImportacao {
  if (
    typeof dados !== "object" ||
    dados === null ||
    Array.isArray(dados)
  ) {
    throw new ErroApi(
      "DADOS_INVALIDOS",

      400,

      "Solicitação de consulta inválida.",
    );
  }

  const objeto =
    dados as Record<string, unknown>;

  const campos =
    Object.keys(objeto);

  if (
    campos.length !== 1 ||
    campos[0] !== "importacaoId"
  ) {
    throw new ErroApi(
      "DADOS_INVALIDOS",

      400,

      "A solicitação deve conter exclusivamente o identificador da importação.",
    );
  }

  const importacaoId =
    objeto.importacaoId;

  if (
    typeof importacaoId !== "string" ||

    importacaoId.length === 0 ||

    importacaoId.length >
      CONFIGURACAO_ENDPOINT.maximoCaracteresId ||

    !/^[a-zA-Z0-9_-]+$/.test(importacaoId)
  ) {
    throw new ErroApi(
      "DADOS_INVALIDOS",

      400,

      "Identificador de importação inválido.",
    );
  }

  return {
    importacaoId,
  };
}

/* =========================================================
   CONVERTER ERROS DO SERVIÇO

   Não expõe mensagens internas, stack traces,
   configurações do Firestore ou informações
   de outros administradores.
========================================================= */

function converterErroConsulta(
  erro: unknown,
): never {
  if (erro instanceof ErroApi) {
    throw erro;
  }

  if (!(erro instanceof ErroServicoImportacao)) {
    throw erro;
  }

  /* =======================================================
     PROTEGER EXISTÊNCIA DE RECURSOS

     A resposta não deve permitir que um administrador
     descubra importações pertencentes a outras contas.
  ======================================================= */

  if (
    erro.statusHttp === 404 ||
    erro.codigo === "ACESSO_NEGADO"
  ) {
    throw new ErroApi(
      "RECURSO_NAO_ENCONTRADO",

      404,

      "Importação não encontrada ou indisponível.",
    );
  }

  switch (erro.codigo) {
    /* =====================================================
       SOLICITAÇÃO INVÁLIDA
    ===================================================== */

    case "DADOS_INVALIDOS":

      throw new ErroApi(
        "DADOS_INVALIDOS",

        400,

        "Os dados informados para consulta são inválidos.",
      );

    /* =====================================================
       PERMISSÕES ADMINISTRATIVAS
    ===================================================== */

    case "PERMISSAO_INSUFICIENTE":
    case "PERMISSOES_DESATUALIZADAS":

      throw new ErroApi(
        "OPERACAO_NAO_PERMITIDA",

        403,

        "A conta administrativa não possui autorização para realizar esta consulta.",
      );

    /* =====================================================
       IMPORTAÇÃO INDISPONÍVEL
    ===================================================== */

    case "IMPORTACAO_EXPIRADA":
    case "IMPORTACAO_CANCELADA":

      throw new ErroApi(
        "CONFLITO",

        409,

        "A importação não está mais disponível para utilização.",
      );

    /* =====================================================
       FALHAS TEMPORÁRIAS
    ===================================================== */

    case "TEMPO_LIMITE_EXCEDIDO":

      throw new ErroApi(
        "SERVICO_INDISPONIVEL",

        503,

        "Não foi possível concluir a consulta neste momento.",
      );

    /* =====================================================
       FALHAS INTERNAS

       Encaminha ao tratamento central da API.
    ===================================================== */

    case "FALHA_PERSISTENCIA":
    case "ERRO_INTERNO":
    default:

      throw erro;
  }
}

/* =========================================================
   CONSTRUIR MENSAGEM DA CONSULTA

   A mensagem representa o estado da importação.

   Uma consulta bem-sucedida não significa
   necessariamente que a extração foi concluída.
========================================================= */

function construirMensagemConsulta(
  resultado: ResultadoImportacaoProdutoApi,
): string {
  switch (resultado.status) {
    case "pendente":

      return "A importação está aguardando processamento.";

    case "processando":

      return "A importação ainda está em processamento.";

    case "concluida":

      return "Importação concluída. Os dados estão disponíveis para revisão.";

    case "parcial":

      return "Importação parcial. Revise os campos e avisos apresentados.";

    case "falhou":

      return "Não foi possível concluir a extração dos dados do fornecedor.";

    case "expirada":

      return "O prazo de utilização da importação foi excedido.";

    case "cancelada":

      return "A importação foi cancelada.";

    default:

      return "Importação localizada com sucesso.";
  }
}

/* =========================================================
   ENDPOINT ADMINISTRATIVO

   POST /consultarImportacaoProduto
========================================================= */

export const consultarImportacaoProduto =
  criarEndpoint<ResultadoImportacaoProdutoApi>({
    metodo: "POST",

    tamanhoMaximoBytes:
      CONFIGURACAO_ENDPOINT.tamanhoMaximoBytes,

    /* =====================================================
       PROTEÇÕES CENTRAIS
    ===================================================== */

    protecao: {
      perfil: "administrador",

      permissoes: [
        PERMISSOES.PRODUTOS_IMPORTAR,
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
           VALIDAR SOLICITAÇÃO
        ================================================= */

        const solicitacao =
          validarSolicitacao(
            contexto.dados,
          );

        /* =================================================
           CONSULTAR SERVIÇO DE PERSISTÊNCIA

           O serviço será responsável por:

           - Confirmar a identidade administrativa.
           - Confirmar as permissões atuais.
           - Verificar a propriedade da importação.
           - Verificar a validade da importação.
           - Registrar eventual expiração.
           - Restringir dados indisponíveis.
           - Converter datas para o formato da API.
        ================================================= */

        const resultado =
          await consultarImportacaoProdutoService(
            solicitacao.importacaoId,

            contexto.autenticacao,
          );

        /* =================================================
           CONSTRUIR RESPOSTA
        ================================================= */

        return {
          status: 200,

          mensagem:
            construirMensagemConsulta(
              resultado,
            ),

          dados: resultado,
        };

      } catch (erro) {
        converterErroConsulta(erro);
      }
    },
  });