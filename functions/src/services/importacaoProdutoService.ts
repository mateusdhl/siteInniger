import { randomUUID } from "node:crypto";

import {
  adminDb,
} from "../config/firebaseAdmin";

import {
  PERMISSOES,
  type ContextoAutenticacao,
  type AdministradorAutenticado,
} from "../types/autenticacao";

import type {
  Fornecedor,
} from "../types/fornecedor";

import type {
  SolicitarImportacaoProduto,
  ResultadoExtracaoProduto,
  CodigoErroImportacao,
} from "../types/importacaoProduto";

import {
  LIMITES_PADRAO_IMPORTACAO,
  type FornecedorAutorizadoImportador,
  type ContextoIdentificacaoImportador,
  type ContextoExecucaoImportador,
} from "../importadores/contratoImportador";

import {
  registrarImportador,
  bloquearRegistroImportadores,
  registroImportadoresBloqueado,
  selecionarImportador,
} from "../importadores/registroImportadores";

import {
  criarImportadorGenerico,
} from "../importadores/importadorGenerico";

import {
  criarImportadorMiess,
} from "../importadores/importadorMiess";

import {
  criarClienteHttpSeguro,
} from "../importadores/clienteHttpSeguro";

import {
  normalizarDominiosPermitidos,
} from "../utils/validacaoUrl";

/* =========================================================
   INNIGER — SERVIÇO CENTRAL DE IMPORTAÇÃO

   Responsabilidades:
   - Validar solicitações administrativas.
   - Confirmar permissões administrativas.
   - Consultar fornecedores cadastrados.
   - Verificar autorização de importação.
   - Selecionar adaptadores.
   - Controlar requisições externas.
   - Coordenar a extração de produtos.
   - Retornar resultados para persistência.

   Não realiza:
   - Publicação automática.
   - Cadastro automático de produtos.
   - Alteração de estoque.
   - Alteração de preços internos.
   - Download de imagens.
   - Aprovação automática de conteúdo.
========================================================= */

/* =========================================================
   COLEÇÕES
========================================================= */

const COLECOES = Object.freeze({
  administradores: "administradores",

  fornecedores: "fornecedores",

  importacoesProdutos: "importacoesProdutos",
});

/* =========================================================
   CONFIGURAÇÕES DO SERVIÇO
========================================================= */

const CONFIGURACAO_IMPORTACAO = Object.freeze({
  maximoCaracteresUrl: 2048,

  maximoCaracteresId: 128,

  minimoCaracteresIdempotencia: 16,

  maximoCaracteresIdempotencia: 128,
});

/* =========================================================
   CÓDIGOS DE ERRO DO SERVIÇO
========================================================= */

export type CodigoErroServicoImportacao =
  | CodigoErroImportacao
  | "DADOS_INVALIDOS"
  | "ACESSO_NEGADO"
  | "PERMISSAO_INSUFICIENTE"
  | "PERMISSOES_DESATUALIZADAS"
  | "FINALIDADE_NAO_IMPLEMENTADA";

/* =========================================================
   ERRO PERSONALIZADO
========================================================= */

export class ErroServicoImportacao
  extends Error {

  public readonly codigo:
    CodigoErroServicoImportacao;

  public readonly statusHttp: number;

  public readonly campo: string | null;

  constructor(
    codigo: CodigoErroServicoImportacao,

    mensagem: string,

    statusHttp: number,

    campo: string | null = null,
  ) {
    super(mensagem);

    this.name = "ErroServicoImportacao";

    this.codigo = codigo;

    this.statusHttp = statusHttp;

    this.campo = campo;
  }
}

/* =========================================================
   TIPOS INTERNOS
========================================================= */

interface SolicitacaoValidada {
  readonly url: string;

  readonly dominio: string;

  readonly fornecedorId: string;

  readonly finalidade: "novo_produto";

  readonly chaveIdempotencia: string;
}

interface FornecedorValidado {
  readonly fornecedor:
    FornecedorAutorizadoImportador;

  readonly versao: number;
}

/* =========================================================
   RESULTADO INTERNO DO SERVIÇO

   Este resultado é destinado à camada de
   persistência.

   Não deverá ser retornado diretamente
   ao frontend.
========================================================= */

export interface ResultadoExecucaoImportacao {
  readonly importacaoId: string;

  readonly requestId: string;

  readonly fornecedorId: string;

  readonly versaoFornecedor: number;

  readonly adaptadorId: string;

  readonly versaoAdaptador: string;

  readonly urlOriginal: string;

  readonly dominio: string;

  readonly solicitadoPor: string;

  readonly chaveIdempotencia: string;

  readonly finalidade: "novo_produto";

  readonly iniciadoEm: Date;

  readonly concluidoEm: Date;

  readonly resultado: ResultadoExtracaoProduto;
}

/* =========================================================
   VALIDAR OBJETO
========================================================= */

function ehObjeto(
  valor: unknown,
): valor is Record<string, unknown> {
  return (
    typeof valor === "object" &&

    valor !== null &&

    !Array.isArray(valor)
  );
}

/* =========================================================
   VALIDAR IDENTIFICADOR

   Impede separadores de caminhos e caracteres
   incompatíveis com identificadores internos.
========================================================= */

function validarIdentificador(
  valor: unknown,

  campo: string,
): string {
  if (
    typeof valor !== "string" ||

    valor.length === 0 ||

    valor.length >
      CONFIGURACAO_IMPORTACAO
        .maximoCaracteresId ||

    !/^[a-zA-Z0-9_-]+$/.test(valor)
  ) {
    throw new ErroServicoImportacao(
      "DADOS_INVALIDOS",

      "Identificador inválido.",

      400,

      campo,
    );
  }

  return valor;
}

/* =========================================================
   VALIDAR CHAVE DE IDEMPOTÊNCIA

   A reserva persistente da chave será realizada
   pela camada de persistência antes da execução.
========================================================= */

function validarChaveIdempotencia(
  valor: unknown,
): string {
  if (
    typeof valor !== "string" ||

    valor.length <
      CONFIGURACAO_IMPORTACAO
        .minimoCaracteresIdempotencia ||

    valor.length >
      CONFIGURACAO_IMPORTACAO
        .maximoCaracteresIdempotencia ||

    !/^[a-zA-Z0-9_-]+$/.test(valor)
  ) {
    throw new ErroServicoImportacao(
      "DADOS_INVALIDOS",

      "Chave de idempotência inválida.",

      400,

      "chaveIdempotencia",
    );
  }

  return valor;
}

/* =========================================================
   VALIDAR URL INFORMADA

   Validação sintática inicial.

   A proteção contra SSRF, resolução DNS,
   endereços privados e redirecionamentos
   será aplicada pelo cliente HTTP seguro.
========================================================= */

function validarUrlImportacao(
  valor: unknown,
): {
  url: string;
  dominio: string;
} {
  if (
    typeof valor !== "string" ||

    valor.length === 0 ||

    valor.length >
      CONFIGURACAO_IMPORTACAO
        .maximoCaracteresUrl ||

    // eslint-disable-next-line no-control-regex -- Bloqueio intencional de caracteres de controle em URLs.
    /[\u0000-\u0020\u007F\\]/.test(valor)
  ) {
    throw new ErroServicoImportacao(
      "URL_INVALIDA",

      "Informe uma URL válida.",

      400,

      "url",
    );
  }

  let endereco: URL;

  try {
    endereco = new URL(valor);

  } catch {
    throw new ErroServicoImportacao(
      "URL_INVALIDA",

      "Não foi possível interpretar a URL.",

      400,

      "url",
    );
  }

  if (endereco.protocol !== "https:") {
    throw new ErroServicoImportacao(
      "PROTOCOLO_NAO_PERMITIDO",

      "Somente endereços HTTPS são permitidos.",

      400,

      "url",
    );
  }

  if (
    endereco.username ||

    endereco.password ||

    endereco.port ||

    endereco.hash
  ) {
    throw new ErroServicoImportacao(
      "URL_INVALIDA",

      "A URL contém componentes não permitidos.",

      400,

      "url",
    );
  }

  if (
    endereco.href.length >
      CONFIGURACAO_IMPORTACAO
        .maximoCaracteresUrl
  ) {
    throw new ErroServicoImportacao(
      "URL_INVALIDA",

      "A URL excede o tamanho permitido.",

      400,

      "url",
    );
  }

  return {
    url: endereco.href,

    dominio:
      endereco.hostname.toLowerCase(),
  };
}

/* =========================================================
   VALIDAR SOLICITAÇÃO

   Não permite configurações de rede,
   permissões ou adaptadores enviados
   diretamente pelo frontend.
========================================================= */

export function validarSolicitacaoImportacao(
  valor: unknown,
): SolicitacaoValidada {
  if (!ehObjeto(valor)) {
    throw new ErroServicoImportacao(
      "DADOS_INVALIDOS",

      "Solicitação de importação inválida.",

      400,
    );
  }

  const camposPermitidos = new Set([
    "url",

    "fornecedorId",

    "finalidade",

    "produtoId",

    "variacaoId",

    "vinculoFornecedorId",

    "chaveIdempotencia",
  ]);

  for (const campo of Object.keys(valor)) {
    if (!camposPermitidos.has(campo)) {
      throw new ErroServicoImportacao(
        "DADOS_INVALIDOS",

        "A solicitação contém campos não permitidos.",

        400,
      );
    }
  }

  if (
    valor.finalidade !== "novo_produto"
  ) {
    throw new ErroServicoImportacao(
      "FINALIDADE_NAO_IMPLEMENTADA",

      "Esta etapa permite apenas a importação de novos produtos.",

      400,

      "finalidade",
    );
  }

  if (
    valor.produtoId !== undefined ||

    valor.variacaoId !== undefined ||

    valor.vinculoFornecedorId !== undefined
  ) {
    throw new ErroServicoImportacao(
      "DADOS_INVALIDOS",

      "Uma nova importação não pode modificar produtos existentes.",

      400,
    );
  }

  const endereco =
    validarUrlImportacao(valor.url);

  const fornecedorId =
    validarIdentificador(
      valor.fornecedorId,

      "fornecedorId",
    );

  const chaveIdempotencia =
    validarChaveIdempotencia(
      valor.chaveIdempotencia,
    );

  return {
    url: endereco.url,

    dominio: endereco.dominio,

    fornecedorId,

    finalidade: "novo_produto",

    chaveIdempotencia,
  };
}

/* =========================================================
   VALIDAR CONTEXTO ADMINISTRATIVO
========================================================= */

function validarAdministrador(
  contexto: ContextoAutenticacao,
): AdministradorAutenticado {
  const usuario = contexto.usuario;

  if (
    usuario.perfil !== "administrador"
  ) {
    throw new ErroServicoImportacao(
      "ACESSO_NEGADO",

      "Acesso exclusivamente administrativo.",

      403,
    );
  }

  if (
    !usuario.permissoes.includes(
      PERMISSOES.PRODUTOS_IMPORTAR,
    )
  ) {
    throw new ErroServicoImportacao(
      "PERMISSAO_INSUFICIENTE",

      "A conta não possui permissão para importar produtos.",

      403,
    );
  }

  return usuario;
}

/* =========================================================
   CONFIRMAR PERMISSÕES ATUAIS

   Não depende exclusivamente das permissões
   presentes no token de autenticação.
========================================================= */

async function confirmarPermissoesAtuais(
  administrador: AdministradorAutenticado,
): Promise<void> {
  const documento =
    await adminDb
      .collection(
        COLECOES.administradores,
      )
      .doc(administrador.uid)
      .get();

  const registro =
    documento.data();

  if (
    !documento.exists ||

    !registro ||

    registro.uid !== administrador.uid ||

    registro.status !== "ativo" ||

    registro.cargo !== administrador.cargo
  ) {
    throw new ErroServicoImportacao(
      "ACESSO_NEGADO",

      "A conta administrativa não está autorizada.",

      403,
    );
  }

  if (
    registro.versaoPermissoes !==
      administrador.versaoPermissoes
  ) {
    throw new ErroServicoImportacao(
      "PERMISSOES_DESATUALIZADAS",

      "As permissões foram atualizadas. Autentique-se novamente.",

      403,
    );
  }

  if (
    !Array.isArray(registro.permissoes) ||

    !registro.permissoes.includes(
      PERMISSOES.PRODUTOS_IMPORTAR,
    )
  ) {
    throw new ErroServicoImportacao(
      "PERMISSAO_INSUFICIENTE",

      "A permissão de importação não está disponível.",

      403,
    );
  }
}

/* =========================================================
   OBTER FORNECEDOR AUTORIZADO

   Todas as configurações são obtidas do
   Firestore pelo backend.

   Nenhuma configuração enviada pelo
   frontend será utilizada.
========================================================= */

async function obterFornecedorAutorizado(
  fornecedorId: string,

  dominio: string,
): Promise<FornecedorValidado> {
  const documento =
    await adminDb
      .collection(
        COLECOES.fornecedores,
      )
      .doc(fornecedorId)
      .get();

  if (!documento.exists) {
    throw new ErroServicoImportacao(
      "FORNECEDOR_NAO_ENCONTRADO",

      "Fornecedor não encontrado.",

      404,

      "fornecedorId",
    );
  }

  const fornecedor =
    documento.data() as
      Fornecedor | undefined;

  if (
    !fornecedor ||

    fornecedor.id !== fornecedorId ||

    !Number.isSafeInteger(
      fornecedor.versao,
    ) ||

    fornecedor.versao < 1
  ) {
    throw new ErroServicoImportacao(
      "ERRO_INTERNO",

      "O cadastro do fornecedor está inconsistente.",

      500,
    );
  }

  /* =======================================================
     VALIDAR STATUS
  ======================================================= */

  if (fornecedor.status !== "ativo") {
    throw new ErroServicoImportacao(
      "FORNECEDOR_INATIVO",

      "O fornecedor não está ativo.",

      403,

      "fornecedorId",
    );
  }

  /* =======================================================
     VALIDAR CONFIGURAÇÃO DE IMPORTAÇÃO
  ======================================================= */

  const configuracao =
    fornecedor.importacao;

  if (
    !configuracao ||

    configuracao.habilitada !== true ||

    !Array.isArray(
      configuracao.tiposIntegracao,
    ) ||

    !configuracao.tiposIntegracao
      .includes("url")
  ) {
    throw new ErroServicoImportacao(
      "IMPORTACAO_DESABILITADA",

      "A importação por URL não está habilitada para este fornecedor.",

      403,
    );
  }

  /* =======================================================
     VALIDAR CONFIGURAÇÕES PERSISTIDAS
  ======================================================= */

  if (
    typeof configuracao
      .permiteImportacaoImagens !== "boolean" ||

    typeof configuracao
      .permiteImportacaoDescricoes !== "boolean" ||

    typeof configuracao
      .permiteImportacaoPrecos !== "boolean" ||

    typeof configuracao
      .permiteImportacaoEstoque !== "boolean" ||

    typeof configuracao
      .requerAutenticacaoExterna !== "boolean" ||

    (
      configuracao.adaptadorId !== null &&

      typeof configuracao.adaptadorId !== "string"
    )
  ) {
    throw new ErroServicoImportacao(
      "IMPORTACAO_DESABILITADA",

      "A configuração de importação do fornecedor é inválida.",

      403,
    );
  }

  /* =======================================================
     VALIDAR AUTENTICAÇÃO EXTERNA
  ======================================================= */

  if (
    configuracao.requerAutenticacaoExterna
  ) {
    throw new ErroServicoImportacao(
      "AUTENTICACAO_EXTERNA_NECESSARIA",

      "Este fornecedor exige uma integração autenticada ainda não disponível.",

      403,
    );
  }

  /* =======================================================
     VALIDAR DOMÍNIOS AUTORIZADOS
  ======================================================= */

  const dominiosPermitidos =
    normalizarDominiosPermitidos(
      configuracao.dominiosPermitidos,
    );

  if (
    !dominiosPermitidos ||

    dominiosPermitidos.length === 0 ||

    !dominiosPermitidos.includes(dominio)
  ) {
    throw new ErroServicoImportacao(
      "DOMINIO_NAO_AUTORIZADO",

      "O domínio informado não está autorizado para este fornecedor.",

      403,

      "url",
    );
  }

  /* =======================================================
     VALIDAR NOME DO FORNECEDOR
  ======================================================= */

  const nome =
    fornecedor.identificacao
      ?.nomeFantasia;

  if (
    typeof nome !== "string" ||

    nome.trim().length === 0
  ) {
    throw new ErroServicoImportacao(
      "ERRO_INTERNO",

      "A identificação do fornecedor está incompleta.",

      500,
    );
  }

  /* =======================================================
     AUTORIZAÇÃO DE USO DE CONTEÚDO

     A configuração técnica de importação não
     substitui a autorização de uso do conteúdo.

     Ambas precisam estar habilitadas.
  ======================================================= */

  const autorizacao =
    fornecedor.autorizacaoConteudo;

  const permiteImportacaoImagens =
    configuracao
      .permiteImportacaoImagens === true &&

    autorizacao?.imagens === "autorizado";

  const permiteImportacaoDescricoes =
    configuracao
      .permiteImportacaoDescricoes === true &&

    autorizacao?.descricoes === "autorizado";

  /* =======================================================
     CONSTRUIR CONTEXTO RESTRITO

     Não encaminhar informações comerciais
     internas, contatos ou credenciais.
  ======================================================= */

  return {
    versao: fornecedor.versao,

    fornecedor: Object.freeze({
      id: fornecedorId,

      nome: nome.trim(),

      adaptadorId:
        configuracao.adaptadorId,

      dominiosPermitidos:
        Object.freeze([
          ...dominiosPermitidos,
        ]),

      permiteImportacaoImagens,

      permiteImportacaoDescricoes,

      permiteImportacaoPrecos:
        configuracao
          .permiteImportacaoPrecos === true,

      permiteImportacaoEstoque:
        configuracao
          .permiteImportacaoEstoque === true,

      requerAutenticacaoExterna: false,
    }),
  };
}

/* =========================================================
   INICIALIZAR REGISTRO DE IMPORTADORES

   O registro é inicializado uma vez por
   instância do backend.

   Após a inicialização, não será permitido
   registrar adaptadores dinamicamente.
========================================================= */

let registroInicializado = false;

export function inicializarImportadores(): void {
  if (registroInicializado) {
    return;
  }

  if (registroImportadoresBloqueado()) {
    throw new ErroServicoImportacao(
      "ERRO_INTERNO",

      "O registro de importadores está indisponível.",

      500,
    );
  }

  /* =======================================================
     ADAPTADORES ESPECÍFICOS
  ======================================================= */

  registrarImportador(
    criarImportadorMiess(),

    true,
  );

  /*
   * FUTUROS FORNECEDORES
   *
   * registrarImportador(
   *   criarImportadorNovoFornecedor(),
   *   true,
   * );
   */

  /* =======================================================
     ADAPTADOR GENÉRICO
  ======================================================= */

  registrarImportador(
    criarImportadorGenerico(),

    true,
  );

  /* =======================================================
     BLOQUEAR ALTERAÇÕES NO REGISTRO
  ======================================================= */

  bloquearRegistroImportadores();

  registroInicializado = true;
}

/* =========================================================
   CONVERTER ERRO DE SELEÇÃO
========================================================= */

function statusHttpSelecao(
  codigo: CodigoErroImportacao,
): number {
  switch (codigo) {
    case "DOMINIO_NAO_AUTORIZADO":
    case "IMPORTACAO_DESABILITADA":
      return 403;

    case "ADAPTADOR_NAO_ENCONTRADO":
      return 422;

    default:
      return 500;
  }
}

/* =========================================================
   EXECUTAR IMPORTAÇÃO DE PRODUTO

   Função interna do backend.

   A camada de persistência deverá reservar
   a chave de idempotência e registrar a
   solicitação antes de chamar esta função.

   Não conectar diretamente a um endpoint
   público ou administrativo nesta etapa.
========================================================= */

export async function executarImportacaoProduto(
  dados: SolicitarImportacaoProduto,

  contexto: ContextoAutenticacao,

  importacaoIdReservado: string,

  requestId: string,

  signalExterno?: AbortSignal,
): Promise<ResultadoExecucaoImportacao> {

  /* =======================================================
     VALIDAR IDENTIDADE ADMINISTRATIVA
  ======================================================= */

  const administrador =
    validarAdministrador(contexto);

  /* =======================================================
     VALIDAR SOLICITAÇÃO
  ======================================================= */

  const solicitacao =
    validarSolicitacaoImportacao(dados);

  const importacaoId =
    validarIdentificador(
      importacaoIdReservado,

      "importacaoId",
    );

  const requestIdValidado =
    validarIdentificador(
      requestId,

      "requestId",
    );

  /* =======================================================
     CONTROLAR TEMPO DE EXECUÇÃO
  ======================================================= */

  const iniciadoEm = new Date();

  const signalTimeout =
    AbortSignal.timeout(
      LIMITES_PADRAO_IMPORTACAO
        .timeoutTotalMs,
    );

  const signal =
    signalExterno

      ? AbortSignal.any([
          signalExterno,

          signalTimeout,
        ])

      : signalTimeout;

  function verificarCancelamento(): void {
    if (signalTimeout.aborted) {
      throw new ErroServicoImportacao(
        "TEMPO_LIMITE_EXCEDIDO",

        "O tempo limite da importação foi excedido.",

        504,
      );
    }

    if (signal.aborted) {
      throw new ErroServicoImportacao(
        "IMPORTACAO_CANCELADA",

        "A importação foi cancelada.",

        409,
      );
    }
  }

  verificarCancelamento();

  /* =======================================================
     CONFIRMAR PERMISSÕES ATUAIS
  ======================================================= */

  await confirmarPermissoesAtuais(
    administrador,
  );

  verificarCancelamento();

  /* =======================================================
     OBTER FORNECEDOR
  ======================================================= */

  const fornecedorValidado =
    await obterFornecedorAutorizado(
      solicitacao.fornecedorId,

      solicitacao.dominio,
    );

  verificarCancelamento();

  /* =======================================================
     INICIALIZAR IMPORTADORES
  ======================================================= */

  inicializarImportadores();

  /* =======================================================
     CONSTRUIR CONTEXTO DE IDENTIFICAÇÃO
  ======================================================= */

  const contextoIdentificacao:
    ContextoIdentificacaoImportador = {
      url: solicitacao.url,

      dominio: solicitacao.dominio,

      fornecedor:
        fornecedorValidado.fornecedor,

      plataformaDetectada: null,
    };

  /* =======================================================
     SELECIONAR ADAPTADOR
  ======================================================= */

  const selecao =
    selecionarImportador(
      contextoIdentificacao,
    );

  if (!selecao.sucesso) {
    throw new ErroServicoImportacao(
      selecao.codigo,

      selecao.mensagem,

      statusHttpSelecao(
        selecao.codigo,
      ),
    );
  }

  const adaptador =
    selecao.candidato.importador;

  /* =======================================================
     CRIAR CLIENTE HTTP SEGURO
  ======================================================= */

  const clienteHttp =
    criarClienteHttpSeguro({
      fornecedor:
        fornecedorValidado.fornecedor,

      limites:
        LIMITES_PADRAO_IMPORTACAO,

      signal,
    });

  /* =======================================================
     CONSTRUIR CONTEXTO DE EXECUÇÃO

     O adaptador recebe exclusivamente as
     informações necessárias para importar.
  ======================================================= */

  const contextoExecucao:
    ContextoExecucaoImportador = {
      importacaoId,

      requestId:
        requestIdValidado,

      url: solicitacao.url,

      dominio:
        solicitacao.dominio,

      fornecedor:
        fornecedorValidado.fornecedor,

      plataformaDetectada:
        selecao.candidato.plataforma,

      limites:
        LIMITES_PADRAO_IMPORTACAO,

      clienteHttp,

      paginaInicial: null,

      signal,
    };

  verificarCancelamento();

  /* =======================================================
     EXECUTAR ADAPTADOR
  ======================================================= */

  let resultado:
    ResultadoExtracaoProduto;

  try {
    resultado =
      await adaptador.importar(
        contextoExecucao,
      );

  } catch {
    verificarCancelamento();

    throw new ErroServicoImportacao(
      "FALHA_EXTRACAO",

      "Não foi possível executar o adaptador do fornecedor.",

      502,
    );
  }

  verificarCancelamento();

  /* =======================================================
     VALIDAR ORÇAMENTO FINAL
  ======================================================= */

  const consumo =
    clienteHttp.obterConsumo();

  if (
    consumo.tempoRestanteMs <= 0
  ) {
    throw new ErroServicoImportacao(
      "TEMPO_LIMITE_EXCEDIDO",

      "O tempo limite da importação foi excedido.",

      504,
    );
  }

  if (
    consumo.requisicoesRealizadas >
      LIMITES_PADRAO_IMPORTACAO
        .maximoRequisicoes ||

    consumo.redirecionamentosRealizados >
      LIMITES_PADRAO_IMPORTACAO
        .maximoRedirecionamentos ||

    consumo.bytesRecebidos >
      LIMITES_PADRAO_IMPORTACAO
        .maximoBytesTotais
  ) {
    throw new ErroServicoImportacao(
      "LIMITE_EXTERNO_EXCEDIDO",

      "O orçamento de requisições externas foi excedido.",

      502,
    );
  }

  /* =======================================================
     RETORNAR RESULTADO INTERNO

     A próxima camada será responsável por:

     - Confirmar novamente o estado administrativo.
     - Confirmar a versão do fornecedor.
     - Validar o resultado normalizado.
     - Persistir a importação.
     - Registrar a auditoria.
     - Controlar a idempotência.
     - Impedir consumo duplicado.
  ======================================================= */

  return {
    importacaoId,

    requestId:
      requestIdValidado,

    fornecedorId:
      solicitacao.fornecedorId,

    versaoFornecedor:
      fornecedorValidado.versao,

    adaptadorId:
      adaptador.identificacao.id,

    versaoAdaptador:
      adaptador.identificacao.versao,

    urlOriginal:
      solicitacao.url,

    dominio:
      solicitacao.dominio,

    solicitadoPor:
      administrador.uid,

    chaveIdempotencia:
      solicitacao.chaveIdempotencia,

    finalidade:
      solicitacao.finalidade,

    iniciadoEm,

    concluidoEm:
      new Date(),

    resultado,
  };
}

/* =========================================================
   GERAR IDENTIFICADOR DE IMPORTAÇÃO

   A camada de persistência deverá reservar
   o identificador antes da execução.
========================================================= */

export function gerarIdImportacao(): string {
  return randomUUID();
}