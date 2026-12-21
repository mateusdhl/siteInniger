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
  SolicitarImportacaoProduto,
  ImportacaoProdutoSolicitada,
} from "../../types/importacaoProduto";

import {
  ErroServicoImportacao,
  validarSolicitacaoImportacao,
} from "../../services/importacaoProdutoService";

import {
  solicitarImportacaoProduto,
} from "../../services/persistenciaImportacaoService";

/* =========================================================
   INNIGER — ENDPOINT DE IMPORTAÇÃO DE PRODUTOS

   Responsabilidades:
   - Receber solicitações administrativas.
   - Validar identidade e permissões.
   - Validar os dados recebidos.
   - Encaminhar a solicitação ao serviço de persistência.
   - Retornar uma resposta padronizada.
   - Proteger informações internas.

   Não realiza:
   - Requisições externas diretamente.
   - Gravações diretas no Firestore.
   - Cadastro automático de produtos.
   - Publicação automática.
   - Alteração de preços.
   - Alteração de estoque.
========================================================= */

/* =========================================================
   CONFIGURAÇÕES DO ENDPOINT
========================================================= */

const CONFIGURACAO_ENDPOINT = Object.freeze({
  tamanhoMaximoBytes: 8 * 1024,
});

/* =========================================================
   NORMALIZAR SOLICITAÇÃO

   Reconstrói a solicitação utilizando exclusivamente
   os campos validados pelo serviço central.

   Nenhuma propriedade adicional enviada pelo
   frontend será encaminhada ao importador.
========================================================= */

function normalizarSolicitacao(
  dados: unknown,
): SolicitarImportacaoProduto {
  const solicitacao =
    validarSolicitacaoImportacao(dados);

  return {
    url: solicitacao.url,

    fornecedorId:
      solicitacao.fornecedorId,

    finalidade: "novo_produto",

    chaveIdempotencia:
      solicitacao.chaveIdempotencia,
  };
}

/* =========================================================
   CONVERTER ERROS DO SERVIÇO

   Utiliza os códigos e status HTTP suportados
   pelo contrato central de respostas da Inniger.

   Não expõe:
   - Stack traces.
   - Respostas HTTP externas.
   - Credenciais.
   - Tokens.
   - Configurações internas.
   - Informações técnicas do Firestore.
========================================================= */

function converterErroImportacao(
  erro: unknown,
): never {
  if (erro instanceof ErroApi) {
    throw erro;
  }

  if (!(erro instanceof ErroServicoImportacao)) {
    throw erro;
  }

  /* =======================================================
     SOLICITAÇÕES CONFLITANTES
  ======================================================= */

  if (erro.statusHttp === 409) {
    throw new ErroApi(
      "CONFLITO",

      409,

      "A solicitação apresenta um conflito com uma importação existente ou indisponível.",
    );
  }

  switch (erro.codigo) {
    /* =====================================================
       DADOS INVÁLIDOS
    ===================================================== */

    case "DADOS_INVALIDOS":
    case "URL_INVALIDA":
    case "PROTOCOLO_NAO_PERMITIDO":
    case "FINALIDADE_NAO_IMPLEMENTADA":
    case "DADOS_INSUFICIENTES":
    case "DESTINO_NAO_PERMITIDO":

      throw new ErroApi(
        "DADOS_INVALIDOS",

        400,

        "Os dados informados para a importação são inválidos ou não suportados.",
      );

    /* =====================================================
       ACESSO NÃO AUTORIZADO
    ===================================================== */

    case "ACESSO_NEGADO":
    case "PERMISSAO_INSUFICIENTE":
    case "PERMISSOES_DESATUALIZADAS":

      throw new ErroApi(
        "OPERACAO_NAO_PERMITIDA",

        403,

        "A conta administrativa não possui autorização para realizar esta operação.",
      );

    /* =====================================================
       RESTRIÇÕES DO FORNECEDOR
    ===================================================== */

    case "FORNECEDOR_INATIVO":
    case "IMPORTACAO_DESABILITADA":
    case "DOMINIO_NAO_AUTORIZADO":
    case "REDIRECIONAMENTO_NAO_PERMITIDO":
    case "AUTENTICACAO_EXTERNA_NECESSARIA":

      throw new ErroApi(
        "OPERACAO_NAO_PERMITIDA",

        403,

        "A importação não está autorizada para o fornecedor ou endereço informado.",
      );

    /* =====================================================
       RECURSOS NÃO ENCONTRADOS
    ===================================================== */

    case "FORNECEDOR_NAO_ENCONTRADO":
    case "PRODUTO_NAO_ENCONTRADO":

      throw new ErroApi(
        "RECURSO_NAO_ENCONTRADO",

        404,

        "O fornecedor ou produto informado não foi encontrado.",
      );

    /* =====================================================
       IMPORTAÇÕES INDISPONÍVEIS
    ===================================================== */

    case "IMPORTACAO_EXPIRADA":
    case "IMPORTACAO_CANCELADA":

      throw new ErroApi(
        "CONFLITO",

        409,

        "A importação não está mais disponível para processamento.",
      );

    /* =====================================================
       LIMITES E FALHAS EXTERNAS
    ===================================================== */

    case "ACESSO_EXTERNO_NEGADO":
    case "LIMITE_EXTERNO_EXCEDIDO":
    case "TEMPO_LIMITE_EXCEDIDO":
    case "FALHA_EXTRACAO":

      throw new ErroApi(
        "SERVICO_INDISPONIVEL",

        503,

        "Não foi possível concluir a comunicação com o fornecedor neste momento.",
      );

    /* =====================================================
       CONTEÚDO EXTERNO INVÁLIDO
    ===================================================== */

    case "RESPOSTA_MUITO_GRANDE":
    case "TIPO_CONTEUDO_INVALIDO":
    case "FALHA_NORMALIZACAO":

      throw new ErroApi(
        "DADOS_INVALIDOS",

        400,

        "O conteúdo retornado pelo fornecedor não pôde ser processado.",
      );

    /* =====================================================
       ADAPTADOR INDISPONÍVEL
    ===================================================== */

    case "ADAPTADOR_NAO_ENCONTRADO":

      throw new ErroApi(
        "SERVICO_INDISPONIVEL",

        503,

        "Não existe um importador disponível para este fornecedor.",
      );

    /* =====================================================
       FALHAS INTERNAS

       Encaminha o erro ao tratamento central
       para registro técnico e resposta sanitizada.
    ===================================================== */

    case "FALHA_PERSISTENCIA":
    case "ERRO_INTERNO":
    default:

      throw erro;
  }
}

/* =========================================================
   ENDPOINT ADMINISTRATIVO

   POST /importarProduto

   Utiliza a infraestrutura central de segurança
   implementada no projeto Inniger.
========================================================= */

export const importarProduto =
  criarEndpoint<ImportacaoProdutoSolicitada>({
    metodo: "POST",

    tamanhoMaximoBytes:
      CONFIGURACAO_ENDPOINT
        .tamanhoMaximoBytes,

    /* =====================================================
       CONFIGURAÇÕES DE SEGURANÇA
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
       EXECUTAR SOLICITAÇÃO
    ===================================================== */

    executar: async (contexto) => {
      const usuario =
        contexto.autenticacao.usuario;

      /* ===================================================
         CONFIRMAR IDENTIDADE ADMINISTRATIVA
      =================================================== */

      if (
        usuario.perfil !== "administrador" ||

        usuario.emailVerificado !== true
      ) {
        throw new ErroApi(
          "ADMIN_NAO_AUTORIZADO",

          403,

          "Acesso administrativo não autorizado.",
        );
      }

      /* ===================================================
         CONFIRMAR PERMISSÃO ESPECÍFICA
      =================================================== */

      if (
        !usuario.permissoes.includes(
          PERMISSOES.PRODUTOS_IMPORTAR,
        )
      ) {
        throw new ErroApi(
          "OPERACAO_NAO_PERMITIDA",

          403,

          "A conta não possui permissão para importar produtos.",
        );
      }

      try {
        /* =================================================
           VALIDAR E NORMALIZAR SOLICITAÇÃO
        ================================================= */

        const solicitacao =
          normalizarSolicitacao(
            contexto.dados,
          );

        /* =================================================
           EXECUTAR SERVIÇO DE IMPORTAÇÃO

           O serviço será responsável por:

           - Reservar a chave de idempotência.
           - Confirmar permissões atuais.
           - Consultar o fornecedor.
           - Selecionar o adaptador.
           - Executar a extração.
           - Persistir o resultado.
           - Registrar os eventos de auditoria.
        ================================================= */

        const resultado =
          await solicitarImportacaoProduto(
            solicitacao,

            contexto.autenticacao,
          );

        /* =================================================
           CONSTRUIR MENSAGEM DE RESPOSTA

           Uma solicitação processada não significa
           necessariamente uma extração bem-sucedida.

           O frontend deverá interpretar o status.
        ================================================= */

        let mensagem: string;

        switch (resultado.status) {
          case "concluida":

            mensagem =
              "Importação concluída. Revise os dados antes de cadastrar o produto.";

            break;

          case "parcial":

            mensagem =
              "Importação parcial. Existem informações que precisam de revisão.";

            break;

          case "processando":

            mensagem =
              "A importação está em processamento.";

            break;

          case "falhou":

            mensagem =
              "A importação foi processada, mas não foi possível extrair os dados.";

            break;

          case "expirada":

            mensagem =
              "A importação expirou. Será necessário realizar uma nova solicitação.";

            break;

          case "cancelada":

            mensagem =
              "A importação foi cancelada.";

            break;

          default:

            mensagem =
              "Solicitação de importação localizada.";

            break;
        }

        /* =================================================
           RETORNAR RESPOSTA PADRONIZADA

           Utiliza HTTP 200 porque a solicitação pode
           representar uma importação já existente,
           recuperada pela chave de idempotência.
        ================================================= */

        return {
          status: 200,

          mensagem,

          dados: resultado,
        };

      } catch (erro) {
        converterErroImportacao(erro);
      }
    },
  });