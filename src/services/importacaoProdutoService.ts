import { auth } from "../firebase";
import { requisitarApi } from "./apiService";

import {
  STATUS_IMPORTACAO,
  STATUS_REVISAO_IMPORTACAO,
  CODIGOS_ERRO_IMPORTACAO,
  CODIGOS_AVISO_IMPORTACAO,
  PLATAFORMAS_FORNECEDOR,
  METODOS_EXTRACAO,
  NIVEIS_CONFIANCA_EXTRACAO,
} from "../types/importacaoProduto";

import type {
  SolicitarImportacaoProduto,
  ImportacaoProdutoSolicitada,
  ResultadoImportacaoProdutoApi,
  ConfirmarCadastroImportado,
  ProdutoImportadoCadastrado,
} from "../types/importacaoProduto";

/* =========================================================
   INNIGER — SERVIÇO DE IMPORTAÇÃO DE PRODUTOS

   Responsabilidades:
   - Solicitar importações por URL.
   - Consultar importações existentes.
   - Confirmar cadastros revisados.
   - Validar solicitações e respostas.
   - Preservar a idempotência.
   - Exigir autenticação administrativa.
   - Controlar confirmações simultâneas.

   Não realiza:
   - Requisições diretas aos fornecedores.
   - Gravações diretas no Firestore.
   - Download de imagens.
   - Publicação automática de produtos.
   - Alterações de estoque.

   A autorização definitiva e a auditoria persistente
   são responsabilidades do backend.
========================================================= */

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const CONFIGURACAO_IMPORTACAO = Object.freeze({
  endpointImportar: "importarProduto",
  endpointConsultar: "consultarImportacaoProduto",
  endpointConfirmar: "confirmarCadastroImportado",

  tamanhoMaximoUrl: 2048,
  tamanhoMaximoIdentificador: 128,

  tamanhoMinimoIdempotencia: 16,
  tamanhoMaximoIdempotencia: 128,

  tamanhoMaximoObservacao: 2000,

  timeoutImportacaoMs: 45000,
  timeoutConsultaMs: 15000,
  timeoutConfirmacaoMs: 45000,
});

/* =========================================================
   CONTROLE DE OPERAÇÕES SIMULTÂNEAS
========================================================= */

const confirmacoesEmAndamento = new Set<string>();

/* =========================================================
   TIPOS PÚBLICOS
========================================================= */

export interface NovaImportacaoPorLink {
  readonly url: string;
  readonly fornecedorId: string;
}

export interface SolicitacaoImportacaoPorLink
  extends SolicitarImportacaoProduto {
  readonly fornecedorId: string;
  readonly finalidade: "novo_produto";
}

/* =========================================================
   ERROS LOCAIS DO SERVIÇO
========================================================= */

export type CodigoErroServicoImportacao =
  | "NAO_AUTENTICADO"
  | "ACESSO_NEGADO"
  | "EMAIL_NAO_VERIFICADO"
  | "SESSAO_ALTERADA"
  | "URL_INVALIDA"
  | "FORNECEDOR_INVALIDO"
  | "IMPORTACAO_INVALIDA"
  | "IDEMPOTENCIA_INVALIDA"
  | "FINALIDADE_NAO_IMPLEMENTADA"
  | "CONFIRMACAO_INVALIDA"
  | "CONFIRMACAO_EM_ANDAMENTO"
  | "RESPOSTA_INVALIDA";

export class ImportacaoProdutoError extends Error {
  public readonly codigo: CodigoErroServicoImportacao;

  constructor(
    codigo: CodigoErroServicoImportacao,
    mensagem: string,
  ) {
    super(mensagem);

    this.name = "ImportacaoProdutoError";
    this.codigo = codigo;
  }
}

/* =========================================================
   VALIDADORES BÁSICOS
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

function textoValido(
  valor: unknown,
  tamanhoMaximo: number = 30000,
): valor is string {
  return (
    typeof valor === "string" &&
    valor.trim().length > 0 &&
    valor.length <= tamanhoMaximo
  );
}

function textoOuNulo(valor: unknown): boolean {
  return (
    valor === null ||
    typeof valor === "string"
  );
}

function inteiroNaoNegativo(
  valor: unknown,
): valor is number {
  return (
    typeof valor === "number" &&
    Number.isSafeInteger(valor) &&
    valor >= 0
  );
}

function inteiroOuNulo(valor: unknown): boolean {
  return (
    valor === null ||
    inteiroNaoNegativo(valor)
  );
}

function booleanoOuNulo(valor: unknown): boolean {
  return (
    valor === null ||
    typeof valor === "boolean"
  );
}

function versaoValida(
  valor: unknown,
): valor is number {
  return (
    inteiroNaoNegativo(valor) &&
    valor >= 1
  );
}

function dataValida(
  valor: unknown,
): valor is string {
  return (
    typeof valor === "string" &&
    /^\d{4}-\d{2}-\d{2}T/.test(valor) &&
    Number.isFinite(Date.parse(valor))
  );
}

function dataOuNulo(valor: unknown): boolean {
  return (
    valor === null ||
    dataValida(valor)
  );
}

function pertenceLista(
  valor: unknown,
  valoresPermitidos: readonly string[],
): boolean {
  return (
    typeof valor === "string" &&
    valoresPermitidos.includes(valor)
  );
}

function listaTextosValida(
  valor: unknown,
): boolean {
  return (
    Array.isArray(valor) &&
    valor.every(
      (item) => typeof item === "string",
    )
  );
}

function listaValoresValida(
  valor: unknown,
  valoresPermitidos: readonly string[],
): boolean {
  return (
    Array.isArray(valor) &&
    valor.every(
      (item) =>
        pertenceLista(item, valoresPermitidos),
    )
  );
}

function listaObjetosValida(
  valor: unknown,
  validador: (item: unknown) => boolean,
): boolean {
  return (
    Array.isArray(valor) &&
    valor.every(validador)
  );
}

function camposTextoOuNulo(
  objeto: Record<string, unknown>,
  campos: readonly string[],
): boolean {
  return campos.every(
    (campo) => textoOuNulo(objeto[campo]),
  );
}

/* =========================================================
   VALIDAR IDENTIFICADORES
========================================================= */

function identificadorValido(
  valor: unknown,
): valor is string {
  return (
    typeof valor === "string" &&
    valor.length > 0 &&
    valor.length <=
      CONFIGURACAO_IMPORTACAO.tamanhoMaximoIdentificador &&
    /^[a-zA-Z0-9_-]+$/.test(valor)
  );
}

/* =========================================================
   VALIDAR SKU
========================================================= */

function skuValido(
  valor: unknown,
): valor is string {
  return (
    typeof valor === "string" &&
    /^[A-Z0-9_-]{1,100}$/.test(valor)
  );
}

/* =========================================================
   VALIDAR SLUG
========================================================= */

function slugValido(
  valor: unknown,
): valor is string {
  return (
    textoValido(valor, 180) &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(valor)
  );
}

/* =========================================================
   VALIDAR URL

   A validação de domínio, DNS, IP e redirecionamentos
   permanece exclusivamente no backend.
========================================================= */

function normalizarUrlImportacao(
  valor: unknown,
): string {
  if (
    typeof valor !== "string" ||
    valor.length === 0 ||
    valor.length >
      CONFIGURACAO_IMPORTACAO.tamanhoMaximoUrl
  ) {
    throw new ImportacaoProdutoError(
      "URL_INVALIDA",
      "Informe um link de produto válido.",
    );
  }

  const texto = valor.trim();

  if (
    // eslint-disable-next-line no-control-regex -- Bloqueio intencional de caracteres de controle em URLs.
    /[\u0000-\u0020\u007F\\]/.test(texto) ||
    texto.includes("#")
  ) {
    throw new ImportacaoProdutoError(
      "URL_INVALIDA",
      "O link contém caracteres não permitidos.",
    );
  }

  let url: URL;

  try {
    url = new URL(texto);
  } catch {
    throw new ImportacaoProdutoError(
      "URL_INVALIDA",
      "Não foi possível interpretar o link informado.",
    );
  }

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.hash ||
    !url.hostname
  ) {
    throw new ImportacaoProdutoError(
      "URL_INVALIDA",
      "Informe um link HTTPS válido, sem credenciais ou portas personalizadas.",
    );
  }

  if (
    url.href.length >
      CONFIGURACAO_IMPORTACAO.tamanhoMaximoUrl
  ) {
    throw new ImportacaoProdutoError(
      "URL_INVALIDA",
      "O link excede o tamanho permitido.",
    );
  }

  return url.href;
}

/* =========================================================
   VALIDAR URL RECEBIDA

   A validação sintática não autoriza acesso,
   download ou publicação do conteúdo externo.
========================================================= */

function urlHttpsValida(
  valor: unknown,
): boolean {
  if (
    typeof valor !== "string" ||
    valor.length === 0 ||
    valor.length >
      CONFIGURACAO_IMPORTACAO.tamanhoMaximoUrl
  ) {
    return false;
  }

  try {
    normalizarUrlImportacao(valor);
    return true;
  } catch {
    return false;
  }
}

function urlHttpsOuNulo(
  valor: unknown,
): boolean {
  return (
    valor === null ||
    urlHttpsValida(valor)
  );
}

/* =========================================================
   VALIDAR FORNECEDOR
========================================================= */

function validarFornecedorId(
  valor: unknown,
): string {
  if (!identificadorValido(valor)) {
    throw new ImportacaoProdutoError(
      "FORNECEDOR_INVALIDO",
      "Selecione um fornecedor válido.",
    );
  }

  return valor;
}

/* =========================================================
   VALIDAR CHAVE DE IDEMPOTÊNCIA
========================================================= */

function validarChaveIdempotencia(
  valor: unknown,
): string {
  if (
    typeof valor !== "string" ||
    valor.length <
      CONFIGURACAO_IMPORTACAO.tamanhoMinimoIdempotencia ||
    valor.length >
      CONFIGURACAO_IMPORTACAO.tamanhoMaximoIdempotencia ||
    !/^[a-zA-Z0-9_-]+$/.test(valor)
  ) {
    throw new ImportacaoProdutoError(
      "IDEMPOTENCIA_INVALIDA",
      "A identificação da solicitação é inválida.",
    );
  }

  return valor;
}

/* =========================================================
   GERAR CHAVE DE IDEMPOTÊNCIA

   Uma nova tentativa da mesma operação deverá
   reutilizar a chave original.
========================================================= */

export function gerarChaveIdempotenciaImportacao():
  string {
  if (
    typeof globalThis.crypto?.randomUUID !==
    "function"
  ) {
    throw new ImportacaoProdutoError(
      "IDEMPOTENCIA_INVALIDA",
      "O navegador não disponibiliza um gerador seguro de identificadores.",
    );
  }

  return globalThis.crypto.randomUUID();
}

/* =========================================================
   CRIAR SOLICITAÇÃO DE IMPORTAÇÃO

   Exportação utilizada pelo ImportarProduto.tsx.
========================================================= */

export function criarSolicitacaoImportacao(
  dados: NovaImportacaoPorLink,
): SolicitacaoImportacaoPorLink {
  const url =
    normalizarUrlImportacao(dados.url);

  const fornecedorId =
    validarFornecedorId(dados.fornecedorId);

  return Object.freeze({
    url,

    fornecedorId,

    finalidade: "novo_produto",

    chaveIdempotencia:
      gerarChaveIdempotenciaImportacao(),
  });
}

/* =========================================================
   VALIDAR SOLICITAÇÃO EXISTENTE
========================================================= */

function validarSolicitacaoImportacao(
  dados: SolicitarImportacaoProduto,
): SolicitacaoImportacaoPorLink {
  if (
    dados.finalidade !== "novo_produto" ||
    dados.produtoId !== undefined ||
    dados.variacaoId !== undefined ||
    dados.vinculoFornecedorId !== undefined
  ) {
    throw new ImportacaoProdutoError(
      "FINALIDADE_NAO_IMPLEMENTADA",
      "A operação solicitada ainda não está disponível.",
    );
  }

  return {
    url:
      normalizarUrlImportacao(dados.url),

    fornecedorId:
      validarFornecedorId(dados.fornecedorId),

    finalidade: "novo_produto",

    chaveIdempotencia:
      validarChaveIdempotencia(
        dados.chaveIdempotencia,
      ),
  };
}

/* =========================================================
   VERIFICAR AUTENTICAÇÃO ADMINISTRATIVA

   Esta verificação não substitui a autorização
   definitiva realizada pelo backend.
========================================================= */

async function verificarAdministrador():
  Promise<string> {
  await auth.authStateReady();

  const usuario = auth.currentUser;

  if (!usuario) {
    throw new ImportacaoProdutoError(
      "NAO_AUTENTICADO",
      "É necessário entrar na conta administrativa.",
    );
  }

  const token =
    await usuario.getIdTokenResult(true);

  if (
    auth.currentUser?.uid !== usuario.uid
  ) {
    throw new ImportacaoProdutoError(
      "SESSAO_ALTERADA",
      "A sessão administrativa foi alterada.",
    );
  }

  if (token.claims.admin !== true) {
    throw new ImportacaoProdutoError(
      "ACESSO_NEGADO",
      "Acesso administrativo necessário.",
    );
  }

  if (
    token.claims.email_verified !== true
  ) {
    throw new ImportacaoProdutoError(
      "EMAIL_NAO_VERIFICADO",
      "Verifique o e-mail da conta administrativa.",
    );
  }

  return usuario.uid;
}

/* =========================================================
   CONFIRMAR SESSÃO
========================================================= */

function confirmarSessao(
  uid: string,
): void {
  if (auth.currentUser?.uid !== uid) {
    throw new ImportacaoProdutoError(
      "SESSAO_ALTERADA",
      "A sessão administrativa foi alterada durante a operação.",
    );
  }
}

/* =========================================================
   VALIDAR RESPOSTA DA SOLICITAÇÃO
========================================================= */

function validarImportacaoSolicitada(
  valor: unknown,
): valor is ImportacaoProdutoSolicitada {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    identificadorValido(valor.id) &&

    pertenceLista(
      valor.status,
      STATUS_IMPORTACAO,
    ) &&

    versaoValida(valor.versao) &&

    identificadorValido(
      valor.fornecedorId,
    ) &&

    dataValida(valor.criadoEm)
  );
}

/* =========================================================
   VALIDAR ORIGEM DA IMPORTAÇÃO
========================================================= */

function validarOrigem(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    valor.tipoIntegracao === "url" &&

    identificadorValido(
      valor.fornecedorId,
    ) &&

    urlHttpsOuNulo(valor.urlOriginal) &&

    urlHttpsOuNulo(valor.urlFinal) &&

    textoOuNulo(valor.dominio) &&

    pertenceLista(
      valor.plataforma,
      PLATAFORMAS_FORNECEDOR,
    ) &&

    textoValido(valor.adaptadorId, 128) &&

    textoValido(valor.versaoAdaptador, 100) &&

    listaValoresValida(
      valor.metodosExtracao,
      METODOS_EXTRACAO,
    ) &&

    dataOuNulo(valor.coletadoEm)
  );
}

/* =========================================================
   VALIDAR DESTINO DA IMPORTAÇÃO

   Antes da confirmação, produtoId será nulo.

   Após a confirmação, produtoId deverá conter
   o identificador do produto cadastrado.
========================================================= */

function validarDestino(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    valor.finalidade === "novo_produto" &&

    (
      valor.produtoId === null ||
      identificadorValido(valor.produtoId)
    ) &&

    valor.variacaoId === null &&

    valor.vinculoFornecedorId === null
  );
}

/* =========================================================
   VALIDAR IDENTIFICAÇÃO DO PRODUTO
========================================================= */

function validarIdentificacao(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    camposTextoOuNulo(
      valor,
      [
        "nome",
        "produtoExternoId",
        "skuExterno",
        "referencia",
        "gtin",
        "marca",
        "fabricante",
        "modelo",
      ],
    ) &&

    (
      valor.tipoProduto === null ||
      typeof valor.tipoProduto === "string"
    )
  );
}

/* =========================================================
   VALIDAR CLASSIFICAÇÃO
========================================================= */

function validarClassificacao(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    camposTextoOuNulo(
      valor,
      [
        "departamento",
        "categoria",
        "subcategoria",
      ],
    ) &&

    listaTextosValida(
      valor.caminhoCategorias,
    ) &&

    listaTextosValida(valor.tags) &&

    booleanoOuNulo(valor.adulto)
  );
}

/* =========================================================
   VALIDAR DESCRIÇÕES
========================================================= */

function validarDescricao(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    camposTextoOuNulo(
      valor,
      [
        "curta",
        "completa",
        "modoDeUso",
        "composicao",
      ],
    ) &&

    listaTextosValida(valor.beneficios) &&

    listaTextosValida(valor.caracteristicas) &&

    listaTextosValida(valor.precaucoes)
  );
}

/* =========================================================
   VALIDAR ATRIBUTOS
========================================================= */

function validarAtributo(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    textoValido(valor.chave, 500) &&

    textoValido(valor.nome, 500) &&

    textoValido(valor.valor) &&

    textoOuNulo(valor.unidade)
  );
}

/* =========================================================
   VALIDAR FICHA TÉCNICA
========================================================= */

function validarFichaTecnica(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    camposTextoOuNulo(
      valor,
      [
        "conteudo",
        "embalagem",
        "material",
        "paisOrigem",
      ],
    ) &&

    listaObjetosValida(
      valor.atributos,
      validarAtributo,
    )
  );
}

/* =========================================================
   VALIDAR DIMENSÕES
========================================================= */

function validarDimensoes(
  valor: unknown,
): boolean {
  if (valor === null) {
    return true;
  }

  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    inteiroOuNulo(valor.pesoGramas) &&

    inteiroOuNulo(
      valor.alturaMilimetros,
    ) &&

    inteiroOuNulo(
      valor.larguraMilimetros,
    ) &&

    inteiroOuNulo(
      valor.comprimentoMilimetros,
    )
  );
}

/* =========================================================
   VALIDAR LOGÍSTICA
========================================================= */

function validarLogistica(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    validarDimensoes(
      valor.dimensoesProduto,
    ) &&

    validarDimensoes(
      valor.dimensoesEmbalagem,
    ) &&

    booleanoOuNulo(
      valor.exigeTransporteEspecial,
    )
  );
}

/* =========================================================
   VALIDAR PRECIFICAÇÃO EXTERNA
========================================================= */

function validarPrecificacao(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  const moedaValida =
    valor.moeda === null ||
    (
      typeof valor.moeda === "string" &&
      /^[A-Z]{3}$/.test(valor.moeda)
    );

  return (
    moedaValida &&

    inteiroOuNulo(
      valor.precoAnunciadoCentavos,
    ) &&

    inteiroOuNulo(
      valor.precoOriginalCentavos,
    ) &&

    inteiroOuNulo(
      valor.precoPromocionalCentavos,
    ) &&

    inteiroOuNulo(
      valor.precoAtacadoCentavos,
    ) &&

    inteiroOuNulo(
      valor.quantidadeMinimaAtacado,
    ) &&

    inteiroOuNulo(
      valor.quantidadePorEmbalagem,
    )
  );
}

/* =========================================================
   VALIDAR DISPONIBILIDADE
========================================================= */

function validarDisponibilidade(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    pertenceLista(
      valor.status,
      [
        "disponivel",
        "indisponivel",
        "sob_encomenda",
        "desconhecido",
      ],
    ) &&

    inteiroOuNulo(
      valor.quantidadeDisponivel,
    ) &&

    inteiroOuNulo(
      valor.prazoPreparacaoDias,
    ) &&

    inteiroOuNulo(
      valor.prazoReposicaoDias,
    )
  );
}

/* =========================================================
   VALIDAR MÍDIAS IMPORTADAS

   Não autoriza download ou publicação.
========================================================= */

function validarMidia(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    identificadorValido(valor.id) &&

    pertenceLista(
      valor.tipo,
      ["imagem", "video"],
    ) &&

    urlHttpsValida(valor.urlOrigem) &&

    textoOuNulo(
      valor.descricaoAlternativa,
    ) &&

    inteiroNaoNegativo(valor.ordem) &&

    typeof valor.principal === "boolean" &&

    inteiroOuNulo(valor.larguraPixels) &&

    inteiroOuNulo(valor.alturaPixels) &&

    textoOuNulo(valor.mimeType) &&

    inteiroOuNulo(valor.tamanhoBytes) &&

    textoValido(valor.status, 100) &&

    textoOuNulo(
      valor.midiaArmazenadaId,
    ) &&

    typeof valor.exigeAutorizacaoConteudo ===
      "boolean" &&

    (
      valor.codigoErro === null ||
      pertenceLista(
        valor.codigoErro,
        CODIGOS_ERRO_IMPORTACAO,
      )
    )
  );
}

/* =========================================================
   VALIDAR OPÇÕES DE VARIAÇÃO
========================================================= */

function validarOpcaoVariacao(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    textoValido(valor.nome, 500) &&

    listaTextosValida(valor.valores)
  );
}

function validarValorVariacao(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    textoValido(valor.opcao, 500) &&

    textoValido(valor.valor, 500)
  );
}

/* =========================================================
   VALIDAR VARIAÇÕES
========================================================= */

function validarVariacao(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    identificadorValido(valor.id) &&

    camposTextoOuNulo(
      valor,
      [
        "produtoExternoId",
        "variacaoExternaId",
        "skuExterno",
        "referencia",
        "gtin",
        "nome",
      ],
    ) &&

    listaObjetosValida(
      valor.valores,
      validarValorVariacao,
    ) &&

    validarPrecificacao(
      valor.precificacao,
    ) &&

    validarDisponibilidade(
      valor.disponibilidade,
    ) &&

    (
      valor.logistica === null ||
      validarLogistica(valor.logistica)
    ) &&

    listaTextosValida(valor.midiaIds) &&

    urlHttpsOuNulo(valor.urlOrigem)
  );
}

/* =========================================================
   VALIDAR SEO
========================================================= */

function validarSeo(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    textoOuNulo(valor.titulo) &&

    textoOuNulo(valor.descricao) &&

    listaTextosValida(
      valor.palavrasChave,
    ) &&

    urlHttpsOuNulo(valor.urlCanonica)
  );
}

/* =========================================================
   VALIDAR DADOS IMPORTADOS
========================================================= */

function validarDadosImportados(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    validarIdentificacao(
      valor.identificacao,
    ) &&

    validarClassificacao(
      valor.classificacao,
    ) &&

    validarDescricao(
      valor.descricao,
    ) &&

    validarFichaTecnica(
      valor.fichaTecnica,
    ) &&

    validarLogistica(
      valor.logistica,
    ) &&

    validarPrecificacao(
      valor.precificacao,
    ) &&

    validarDisponibilidade(
      valor.disponibilidade,
    ) &&

    listaObjetosValida(
      valor.midias,
      validarMidia,
    ) &&

    listaObjetosValida(
      valor.opcoesVariacao,
      validarOpcaoVariacao,
    ) &&

    listaObjetosValida(
      valor.variacoes,
      validarVariacao,
    ) &&

    validarSeo(valor.seo)
  );
}

/* =========================================================
   VALIDAR EVIDÊNCIAS
========================================================= */

function validarEvidencia(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    pertenceLista(
      valor.metodo,
      METODOS_EXTRACAO,
    ) &&

    textoOuNulo(valor.referencia) &&

    urlHttpsOuNulo(valor.urlOrigem) &&

    pertenceLista(
      valor.confianca,
      NIVEIS_CONFIANCA_EXTRACAO,
    )
  );
}

/* =========================================================
   VALIDAR RASTREABILIDADE
========================================================= */

function validarRastreabilidade(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    textoValido(valor.campo, 500) &&

    pertenceLista(
      valor.status,
      [
        "extraido",
        "normalizado",
        "derivado",
        "nao_encontrado",
        "invalido",
        "conflitante",
        "restrito",
      ],
    ) &&

    listaObjetosValida(
      valor.evidencias,
      validarEvidencia,
    ) &&

    typeof valor.exigeRevisao === "boolean" &&

    textoOuNulo(valor.observacao)
  );
}

/* =========================================================
   VALIDAR AVISOS
========================================================= */

function validarAviso(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    pertenceLista(
      valor.codigo,
      CODIGOS_AVISO_IMPORTACAO,
    ) &&

    textoOuNulo(valor.campo) &&

    textoValido(valor.mensagem, 5000) &&

    typeof valor.exigeRevisao === "boolean"
  );
}

/* =========================================================
   VALIDAR POSSÍVEIS DUPLICIDADES
========================================================= */

function validarDuplicidade(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    identificadorValido(valor.produtoId) &&

    textoOuNulo(valor.variacaoId) &&

    textoOuNulo(valor.fornecedorId) &&

    textoValido(valor.nome, 1000) &&

    textoValido(valor.skuInterno, 500) &&

    listaValoresValida(
      valor.criterios,
      [
        "gtin",
        "sku_externo",
        "referencia_fornecedor",
        "produto_externo_id",
        "url_origem",
        "nome_marca",
      ],
    ) &&

    pertenceLista(
      valor.confianca,
      NIVEIS_CONFIANCA_EXTRACAO,
    )
  );
}

/* =========================================================
   VALIDAR QUALIDADE
========================================================= */

function validarQualidade(
  valor: unknown,
): boolean {
  if (valor === null) {
    return true;
  }

  if (!ehObjeto(valor)) {
    return false;
  }

  const camposNumericos = [
    "camposAvaliados",
    "camposExtraidos",
    "camposNormalizados",
    "camposDerivados",
    "camposAusentes",
    "camposInvalidos",
    "camposConflitantes",
    "camposRestritos",
  ];

  return (
    camposNumericos.every(
      (campo) =>
        inteiroNaoNegativo(valor[campo]),
    ) &&

    typeof valor.completudePercentual ===
      "number" &&

    Number.isFinite(
      valor.completudePercentual,
    ) &&

    valor.completudePercentual >= 0 &&

    valor.completudePercentual <= 100 &&

    pertenceLista(
      valor.confiancaGeral,
      NIVEIS_CONFIANCA_EXTRACAO,
    ) &&

    listaTextosValida(
      valor.camposObrigatoriosPendentes,
    ) &&

    typeof valor.exigeRevisao === "boolean"
  );
}

/* =========================================================
   VALIDAR REVISÃO ADMINISTRATIVA
========================================================= */

function validarRevisao(
  valor: unknown,
): boolean {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    pertenceLista(
      valor.status,
      STATUS_REVISAO_IMPORTACAO,
    ) &&

    listaTextosValida(
      valor.camposRevisados,
    ) &&

    listaTextosValida(
      valor.camposCorrigidos,
    ) &&

    textoOuNulo(valor.revisadoPor) &&

    dataOuNulo(valor.iniciadoEm) &&

    dataOuNulo(valor.concluidoEm) &&

    textoOuNulo(valor.observacao)
  );
}

/* =========================================================
   VALIDAR ERRO DA IMPORTAÇÃO
========================================================= */

function validarErroImportacao(
  valor: unknown,
): boolean {
  if (valor === null) {
    return true;
  }

  if (!ehObjeto(valor)) {
    return false;
  }

  const statusHttpValido =
    valor.statusHttpExterno === null ||
    (
      typeof valor.statusHttpExterno ===
        "number" &&

      Number.isSafeInteger(
        valor.statusHttpExterno,
      ) &&

      valor.statusHttpExterno >= 100 &&

      valor.statusHttpExterno <= 599
    );

  return (
    pertenceLista(
      valor.codigo,
      CODIGOS_ERRO_IMPORTACAO,
    ) &&

    textoValido(valor.mensagem, 5000) &&

    typeof valor.permiteNovaTentativa ===
      "boolean" &&

    statusHttpValido
  );
}

/* =========================================================
   VALIDAR RESULTADO DETALHADO
========================================================= */

function validarResultadoImportacao(
  valor: unknown,
): valor is ResultadoImportacaoProdutoApi {
  if (!ehObjeto(valor)) {
    return false;
  }

  if (
    !identificadorValido(valor.id) ||

    !versaoValida(valor.versao) ||

    !pertenceLista(
      valor.status,
      STATUS_IMPORTACAO,
    )
  ) {
    return false;
  }

  const possuiDados =
    valor.status === "concluida" ||
    valor.status === "parcial";

  if (
    possuiDados &&
    !validarDadosImportados(valor.dados)
  ) {
    return false;
  }

  if (
    !possuiDados &&
    valor.dados !== null
  ) {
    return false;
  }

  return (
    validarOrigem(valor.origem) &&

    validarDestino(valor.destino) &&

    listaObjetosValida(
      valor.rastreabilidade,
      validarRastreabilidade,
    ) &&

    listaObjetosValida(
      valor.avisos,
      validarAviso,
    ) &&

    listaObjetosValida(
      valor.duplicidades,
      validarDuplicidade,
    ) &&

    validarQualidade(valor.qualidade) &&

    validarRevisao(valor.revisao) &&

    validarErroImportacao(valor.erro) &&

    dataValida(valor.criadoEm) &&

    dataValida(valor.atualizadoEm) &&

    dataOuNulo(valor.concluidoEm) &&

    dataOuNulo(valor.expiraEm) &&

    dataOuNulo(valor.consumidoEm)
  );
}

/* =========================================================
   VALIDAR SOLICITAÇÃO DE CONFIRMAÇÃO

   Validação preliminar do frontend.

   O backend deverá validar integralmente o produto,
   as permissões, a versão e a origem da importação.
========================================================= */

function validarSolicitacaoConfirmacao(
  solicitacao: ConfirmarCadastroImportado,
): ConfirmarCadastroImportado {
  if (
    !ehObjeto(solicitacao) ||

    !identificadorValido(
      solicitacao.importacaoId,
    ) ||

    !versaoValida(
      solicitacao.versaoEsperada,
    ) ||

    solicitacao.versaoEsperada >=
      Number.MAX_SAFE_INTEGER
  ) {
    throw new ImportacaoProdutoError(
      "CONFIRMACAO_INVALIDA",
      "A identificação ou versão da importação é inválida.",
    );
  }

  if (
    solicitacao.confirmouInformacoes !== true ||

    solicitacao.confirmouAvisos !== true
  ) {
    throw new ImportacaoProdutoError(
      "CONFIRMACAO_INVALIDA",
      "Confirme as informações e os avisos da importação.",
    );
  }

  if (
    solicitacao.observacao !== null &&
    (
      typeof solicitacao.observacao !==
        "string" ||

      solicitacao.observacao.length >
        CONFIGURACAO_IMPORTACAO.tamanhoMaximoObservacao
    )
  ) {
    throw new ImportacaoProdutoError(
      "CONFIRMACAO_INVALIDA",
      "A observação da revisão é inválida.",
    );
  }

  const produto = solicitacao.produto;

  if (
    !ehObjeto(produto) ||

    !ehObjeto(produto.identificacao) ||

    !ehObjeto(produto.estoque) ||

    produto.tipo !== "simples" ||

    !Array.isArray(produto.opcoesVariacao) ||

    produto.opcoesVariacao.length !== 0 ||

    !Array.isArray(produto.midiaIds) ||

    produto.midiaIds.length !== 0
  ) {
    throw new ImportacaoProdutoError(
      "CONFIRMACAO_INVALIDA",
      "Os dados revisados do produto são inválidos ou possuem recursos ainda não disponíveis.",
    );
  }

  if (
    !textoValido(
      produto.identificacao.nome,
      250,
    ) ||

    !skuValido(
      produto.identificacao.sku,
    ) ||

    !slugValido(
      produto.identificacao.slug,
    )
  ) {
    throw new ImportacaoProdutoError(
      "CONFIRMACAO_INVALIDA",
      "Revise o nome, o SKU e o slug do produto.",
    );
  }

  if (
    produto.estoque.modalidade !== "proprio" ||

    produto.estoque.quantidadeFisica !== 0 ||

    produto.estoque.controlarEstoque !== true ||

    produto.estoque.permitirVendaSemEstoque !==
      false
  ) {
    throw new ImportacaoProdutoError(
      "CONFIRMACAO_INVALIDA",
      "O estoque inicial do produto é inválido.",
    );
  }

  return {
    importacaoId:
      solicitacao.importacaoId,

    versaoEsperada:
      solicitacao.versaoEsperada,

    produto: {
      ...produto,

      origem: {
        tipo: "importacao_url",

        importacaoId:
          solicitacao.importacaoId,
      },
    },

    observacao:
      solicitacao.observacao?.trim() || null,

    confirmouInformacoes: true,

    confirmouAvisos: true,
  };
}

/* =========================================================
   VALIDAR RESPOSTA DA CONFIRMAÇÃO

   O produto deverá ser cadastrado como rascunho.
========================================================= */

function validarProdutoImportadoCadastrado(
  valor: unknown,
): valor is ProdutoImportadoCadastrado {
  if (!ehObjeto(valor)) {
    return false;
  }

  return (
    identificadorValido(valor.id) &&

    skuValido(valor.sku) &&

    slugValido(valor.slug) &&

    valor.status === "rascunho" &&

    valor.versao === 1 &&

    dataValida(valor.criadoEm) &&

    identificadorValido(
      valor.importacaoId,
    ) &&

    identificadorValido(
      valor.fornecedorId,
    ) &&

    versaoValida(
      valor.versaoImportacao,
    )
  );
}

/* =========================================================
   SOLICITAR IMPORTAÇÃO DE PRODUTO

   Não gera uma nova chave automaticamente.

   Erros da API são propagados para preservar
   códigos, status HTTP e Request ID.
========================================================= */

export async function importarProduto(
  solicitacao: SolicitarImportacaoProduto,
): Promise<ImportacaoProdutoSolicitada> {
  const dados =
    validarSolicitacaoImportacao(
      solicitacao,
    );

  const uid =
    await verificarAdministrador();

  confirmarSessao(uid);

  const resultado =
    await requisitarApi<ImportacaoProdutoSolicitada>(
      CONFIGURACAO_IMPORTACAO.endpointImportar,

      validarImportacaoSolicitada,

      {
        metodo: "POST",

        dados,

        exigirAutenticacao: true,

        exigirAppCheck: true,

        consumirTokenAppCheck: false,

        atualizarTokenAutenticacao: true,

        timeoutMs:
          CONFIGURACAO_IMPORTACAO.timeoutImportacaoMs,
      },
    );

  confirmarSessao(uid);

  if (
    resultado.statusHttp !== 200 ||
    resultado.resposta === null
  ) {
    throw new ImportacaoProdutoError(
      "RESPOSTA_INVALIDA",
      "O servidor retornou uma resposta inesperada durante a importação.",
    );
  }

  const importacao =
    resultado.resposta.dados;

  if (
    importacao.fornecedorId !==
      dados.fornecedorId
  ) {
    throw new ImportacaoProdutoError(
      "RESPOSTA_INVALIDA",
      "O fornecedor retornado não corresponde à solicitação.",
    );
  }

  return importacao;
}

/* =========================================================
   CONSULTAR IMPORTAÇÃO

   Não realiza uma nova requisição ao fornecedor.
========================================================= */

export async function consultarImportacaoProduto(
  importacaoId: string,
): Promise<ResultadoImportacaoProdutoApi> {
  if (!identificadorValido(importacaoId)) {
    throw new ImportacaoProdutoError(
      "IMPORTACAO_INVALIDA",
      "O identificador da importação é inválido.",
    );
  }

  const uid =
    await verificarAdministrador();

  confirmarSessao(uid);

  const resultado =
    await requisitarApi<ResultadoImportacaoProdutoApi>(
      CONFIGURACAO_IMPORTACAO.endpointConsultar,

      validarResultadoImportacao,

      {
        metodo: "POST",

        dados: {
          importacaoId,
        },

        exigirAutenticacao: true,

        exigirAppCheck: true,

        consumirTokenAppCheck: false,

        atualizarTokenAutenticacao: true,

        timeoutMs:
          CONFIGURACAO_IMPORTACAO.timeoutConsultaMs,
      },
    );

  confirmarSessao(uid);

  if (
    resultado.statusHttp !== 200 ||
    resultado.resposta === null
  ) {
    throw new ImportacaoProdutoError(
      "RESPOSTA_INVALIDA",
      "O servidor retornou uma resposta inesperada durante a consulta.",
    );
  }

  const importacao =
    resultado.resposta.dados;

  if (importacao.id !== importacaoId) {
    throw new ImportacaoProdutoError(
      "RESPOSTA_INVALIDA",
      "A importação retornada não corresponde à consulta.",
    );
  }

  return importacao;
}

/* =========================================================
   CONFIRMAR CADASTRO IMPORTADO

   Não realiza novas tentativas automaticamente.

   Em caso de falha de comunicação, a interface
   deverá consultar a importação antes de permitir
   outra tentativa de confirmação.

   A proteção definitiva contra duplicidades
   deverá ser realizada pelo backend.
========================================================= */

export async function confirmarCadastroImportado(
  solicitacao: ConfirmarCadastroImportado,
): Promise<ProdutoImportadoCadastrado> {
  const dados =
    validarSolicitacaoConfirmacao(
      solicitacao,
    );

  const uid =
    await verificarAdministrador();

  confirmarSessao(uid);

  const chaveOperacao =
    `${uid}:${dados.importacaoId}`;

  if (
    confirmacoesEmAndamento.has(
      chaveOperacao,
    )
  ) {
    throw new ImportacaoProdutoError(
      "CONFIRMACAO_EM_ANDAMENTO",
      "Já existe uma confirmação em andamento para esta importação.",
    );
  }

  confirmacoesEmAndamento.add(
    chaveOperacao,
  );

  try {
    const resultado =
      await requisitarApi<ProdutoImportadoCadastrado>(
        CONFIGURACAO_IMPORTACAO.endpointConfirmar,

        validarProdutoImportadoCadastrado,

        {
          metodo: "POST",

          dados,

          exigirAutenticacao: true,

          exigirAppCheck: true,

          consumirTokenAppCheck: false,

          atualizarTokenAutenticacao: true,

          timeoutMs:
            CONFIGURACAO_IMPORTACAO.timeoutConfirmacaoMs,
        },
      );

    confirmarSessao(uid);

    if (
      resultado.statusHttp !== 201 ||
      resultado.resposta === null
    ) {
      throw new ImportacaoProdutoError(
        "RESPOSTA_INVALIDA",
        "Resposta inesperada durante a confirmação. Consulte a importação antes de tentar novamente.",
      );
    }

    const produto =
      resultado.resposta.dados;

    if (
      produto.importacaoId !==
        dados.importacaoId ||

      produto.versaoImportacao !==
        dados.versaoEsperada + 1 ||

      produto.sku !==
        dados.produto.identificacao.sku ||

      produto.slug !==
        dados.produto.identificacao.slug
    ) {
      throw new ImportacaoProdutoError(
        "RESPOSTA_INVALIDA",
        "A resposta não corresponde à confirmação solicitada. Consulte a importação.",
      );
    }

    return produto;
  } finally {
    confirmacoesEmAndamento.delete(
      chaveOperacao,
    );
  }
}

/* =========================================================
   VERIFICAR SE EXISTEM DADOS PARA REVISÃO
========================================================= */

export function importacaoPossuiDadosParaRevisao(
  importacao: ResultadoImportacaoProdutoApi,
): boolean {
  if (
    importacao.status !== "concluida" &&
    importacao.status !== "parcial"
  ) {
    return false;
  }

  if (
    importacao.dados === null ||

    importacao.consumidoEm !== null ||

    importacao.destino.produtoId !== null
  ) {
    return false;
  }

  if (importacao.expiraEm !== null) {
    const expiracao =
      Date.parse(importacao.expiraEm);

    if (
      !Number.isFinite(expiracao) ||
      expiracao <= Date.now()
    ) {
      return false;
    }
  }

  return true;
}

/* =========================================================
   VERIFICAR PROCESSAMENTO
========================================================= */

export function importacaoEmProcessamento(
  importacao:
    | ImportacaoProdutoSolicitada
    | ResultadoImportacaoProdutoApi,
): boolean {
  return (
    importacao.status === "pendente" ||
    importacao.status === "processando"
  );
}