import {
  getToken,
  getLimitedUseToken,
} from "firebase/app-check";

import {
  auth,
  appCheck,
  configuracaoAplicacao,
} from "../firebase";

import {
  AuthError,
  codigoErroAuthValido,
} from "../utils/errosAuth";

import type {
  CodigoErroAutenticacao,
} from "../types/autenticacao";

/* =========================================================
   INNIGER - SERVIÇO CENTRALIZADO DE API
========================================================= */

/* =========================================================
   TIPOS DE REQUISIÇÃO
========================================================= */

export type MetodoHttp =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE";

export type ValorParametro =
  | string
  | number
  | boolean
  | null
  | undefined;

export type ParametrosConsulta = Record<
  string,
  ValorParametro
>;

/* =========================================================
   CONFIGURAÇÕES DA REQUISIÇÃO
========================================================= */

export interface OpcoesRequisicaoApi {
  metodo?: MetodoHttp;

  dados?: unknown;

  parametros?: ParametrosConsulta;

  exigirAutenticacao?: boolean;

  exigirAppCheck?: boolean;

  consumirTokenAppCheck?: boolean;

  atualizarTokenAutenticacao?: boolean;

  timeoutMs?: number;
}

/* =========================================================
   METADADOS DA RESPOSTA
========================================================= */

export interface MetadadosApi {
  readonly requestId: string;

  readonly timestamp: string;

  readonly versaoApi: string;
}

/* =========================================================
   PAGINAÇÃO
========================================================= */

export interface PaginacaoApi {
  readonly limite: number;

  readonly possuiMais: boolean;

  readonly proximoCursor?: string;
}

/* =========================================================
   INFORMAÇÕES DO RATE LIMIT
========================================================= */

export interface InformacoesRateLimit {
  readonly limite: number | null;

  readonly restantes: number | null;

  readonly reiniciaEm: number | null;

  readonly tentarNovamenteEm: number | null;
}

/* =========================================================
   RESPOSTA DE SUCESSO
========================================================= */

export interface RespostaApi<T> {
  readonly sucesso: true;

  readonly mensagem: string;

  readonly dados: T;

  readonly metadados: MetadadosApi;

  readonly paginacao?: PaginacaoApi;
}

/* =========================================================
   RESULTADO DA REQUISIÇÃO
========================================================= */

export interface ResultadoRequisicaoApi<T> {
  readonly statusHttp: number;

  readonly resposta: RespostaApi<T> | null;

  readonly rateLimit: InformacoesRateLimit;
}

/* =========================================================
   VALIDADORES DE RESPOSTA
========================================================= */

export type ValidadorResposta<T> = (
  dados: unknown,
) => dados is T;

/* =========================================================
   CONFIGURAÇÕES DE SEGURANÇA
========================================================= */

const CONFIGURACAO_API = Object.freeze({
  timeoutMinimoMs: 1000,

  timeoutMaximoMs: 60000,

  tamanhoMaximoEndpoint: 100,

  tamanhoMaximoUrl: 4096,

  tamanhoMaximoCorpoBytes: 1024 * 1024,

  tamanhoMaximoRespostaBytes: 2 * 1024 * 1024,

  quantidadeMaximaParametros: 30,

  tamanhoMaximoParametro: 1000,
});

/* =========================================================
   CLASSE DE ERRO DA API
========================================================= */

export class ApiError extends AuthError {
  public readonly statusHttp: number;

  public readonly codigoBackend: string;

  public readonly tentarNovamenteEm: number | null;

  constructor(
    codigo: CodigoErroAutenticacao,
    statusHttp: number,
    requestId?: string,
    tentarNovamenteEm: number | null = null,
    codigoBackend: string = codigo,
  ) {
    super(codigo, requestId);

    this.name = "ApiError";

    this.statusHttp = statusHttp;

    this.codigoBackend = codigoBackend;

    this.tentarNovamenteEm = tentarNovamenteEm;
  }
}

/* =========================================================
   VERIFICAÇÃO DE OBJETOS
========================================================= */

function objetoValido(
  valor: unknown,
): valor is Record<string, unknown> {
  return (
    typeof valor === "object" &&
    valor !== null &&
    !Array.isArray(valor)
  );
}

/* =========================================================
   VALIDAÇÃO DO ENDPOINT

   Aceita somente nomes de Cloud Functions.
   Impede URLs externas e manipulação de caminhos.
========================================================= */

function validarEndpoint(
  endpoint: string,
): string {
  if (
    typeof endpoint !== "string" ||
    endpoint.length === 0 ||
    endpoint.length >
      CONFIGURACAO_API.tamanhoMaximoEndpoint ||
    !/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(endpoint)
  ) {
    throw new ApiError(
      "DADOS_INVALIDOS",
      400,
    );
  }

  return endpoint;
}

/* =========================================================
   VALIDAÇÃO DO MÉTODO HTTP
========================================================= */

function validarMetodo(
  metodo: MetodoHttp,
): void {
  const metodosPermitidos: readonly MetodoHttp[] = [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
  ];

  if (!metodosPermitidos.includes(metodo)) {
    throw new ApiError(
      "DADOS_INVALIDOS",
      400,
    );
  }
}

/* =========================================================
   VALIDAÇÃO DO TIMEOUT
========================================================= */

function validarTimeout(
  timeoutMs: number,
): number {
  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < CONFIGURACAO_API.timeoutMinimoMs ||
    timeoutMs > CONFIGURACAO_API.timeoutMaximoMs
  ) {
    throw new ApiError(
      "DADOS_INVALIDOS",
      400,
    );
  }

  return timeoutMs;
}

/* =========================================================
   CONSTRUÇÃO SEGURA DA URL
========================================================= */

function construirUrl(
  endpoint: string,
  parametros?: ParametrosConsulta,
): string {
  const endpointValidado =
    validarEndpoint(endpoint);

  const urlBase =
    configuracaoAplicacao.apiBaseUrl.replace(
      /\/+$/,
      "",
    );

  const url = new URL(
    `${urlBase}/${endpointValidado}`,
  );

  if (parametros) {
    const entradas = Object.entries(parametros);

    if (
      entradas.length >
      CONFIGURACAO_API.quantidadeMaximaParametros
    ) {
      throw new ApiError(
        "DADOS_INVALIDOS",
        400,
      );
    }

    for (const [chave, valor] of entradas) {
      if (
        !/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(
          chave,
        )
      ) {
        throw new ApiError(
          "DADOS_INVALIDOS",
          400,
        );
      }

      if (valor === null || valor === undefined) {
        continue;
      }

      if (
        typeof valor !== "string" &&
        typeof valor !== "number" &&
        typeof valor !== "boolean"
      ) {
        throw new ApiError(
          "DADOS_INVALIDOS",
          400,
        );
      }

      if (
        typeof valor === "number" &&
        !Number.isFinite(valor)
      ) {
        throw new ApiError(
          "DADOS_INVALIDOS",
          400,
        );
      }

      const valorTexto = String(valor);

      if (
        valorTexto.length >
        CONFIGURACAO_API.tamanhoMaximoParametro
      ) {
        throw new ApiError(
          "DADOS_INVALIDOS",
          400,
        );
      }

      url.searchParams.set(
        chave,
        valorTexto,
      );
    }
  }

  if (
    url.toString().length >
    CONFIGURACAO_API.tamanhoMaximoUrl
  ) {
    throw new ApiError(
      "DADOS_INVALIDOS",
      400,
    );
  }

  return url.toString();
}

/* =========================================================
   OBTENÇÃO DO TOKEN DE AUTENTICAÇÃO
========================================================= */

async function obterTokenAutenticacao(
  atualizarToken: boolean,
): Promise<string> {
  await auth.authStateReady();

  const usuario = auth.currentUser;

  if (!usuario) {
    throw new ApiError(
      "TOKEN_AUSENTE",
      401,
    );
  }

  const token = await usuario.getIdToken(
    atualizarToken,
  );

  if (
    auth.currentUser?.uid !== usuario.uid
  ) {
    throw new ApiError(
      "SESSAO_EXPIRADA",
      401,
    );
  }

  if (
    typeof token !== "string" ||
    token.length === 0
  ) {
    throw new ApiError(
      "TOKEN_INVALIDO",
      401,
    );
  }

  return token;
}

/* =========================================================
   OBTENÇÃO DO TOKEN APP CHECK
========================================================= */

async function obterTokenAppCheck(
  consumirToken: boolean,
): Promise<string> {
  /* Simulação exclusiva do ambiente local. */
  const simulacaoLocalPermitida =
    import.meta.env.DEV === true &&
    import.meta.env.PROD === false &&
    configuracaoAplicacao.usarEmuladores === true &&
    configuracaoAplicacao.projectId === "demo-inniger" &&
    configuracaoAplicacao.apiBaseUrl.replace(/\/+$/, "") ===
      "http://127.0.0.1:5001/demo-inniger/southamerica-east1" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1");

  if (simulacaoLocalPermitida) {
    if (consumirToken) {
      throw new ApiError("APP_CHECK_INVALIDO", 403);
    }

    return "inniger-local-app-check";
  }

  /* Validação real do Firebase App Check. */
  if (!appCheck) {
    throw new ApiError(
      "APP_CHECK_AUSENTE",
      403,
    );
  }

  const resultado = consumirToken
    ? await getLimitedUseToken(appCheck)
    : await getToken(appCheck, false);

  if (
    typeof resultado.token !== "string" ||
    resultado.token.length === 0
  ) {
    throw new ApiError(
      "APP_CHECK_INVALIDO",
      403,
    );
  }

  return resultado.token;
}

/* =========================================================
   CONSTRUÇÃO DOS CABEÇALHOS
========================================================= */

async function construirCabecalhos(
  opcoes: OpcoesRequisicaoApi,
  possuiCorpo: boolean,
): Promise<Headers> {
  const cabecalhos = new Headers();

  cabecalhos.set(
    "Accept",
    "application/json",
  );

  if (possuiCorpo) {
    cabecalhos.set(
      "Content-Type",
      "application/json",
    );
  }

  const exigirAutenticacao =
    opcoes.exigirAutenticacao !== false;

  const exigirAppCheck =
    opcoes.exigirAppCheck !== false ||
    opcoes.consumirTokenAppCheck === true;

  if (exigirAutenticacao) {
    const token = await obterTokenAutenticacao(
      opcoes.atualizarTokenAutenticacao === true,
    );

    cabecalhos.set(
      "Authorization",
      `Bearer ${token}`,
    );
  }

  if (exigirAppCheck) {
    const token = await obterTokenAppCheck(
      opcoes.consumirTokenAppCheck === true,
    );

    cabecalhos.set(
      "X-Firebase-AppCheck",
      token,
    );
  }

  return cabecalhos;
}

/* =========================================================
   SERIALIZAÇÃO DO CORPO DA REQUISIÇÃO
========================================================= */

function serializarCorpo(
  metodo: MetodoHttp,
  dados: unknown,
): string | undefined {
  if (dados === undefined) {
    return undefined;
  }

  if (metodo === "GET") {
    throw new ApiError(
      "DADOS_INVALIDOS",
      400,
    );
  }

  let corpo: string | undefined;

  try {
    corpo = JSON.stringify(dados);
  } catch {
    throw new ApiError(
      "DADOS_INVALIDOS",
      400,
    );
  }

  if (typeof corpo !== "string") {
    throw new ApiError(
      "DADOS_INVALIDOS",
      400,
    );
  }

  const tamanhoBytes =
    new TextEncoder().encode(corpo).byteLength;

  if (
    tamanhoBytes >
    CONFIGURACAO_API.tamanhoMaximoCorpoBytes
  ) {
    throw new ApiError(
      "DADOS_INVALIDOS",
      413,
    );
  }

  return corpo;
}

/* =========================================================
   VALIDAÇÃO DO REQUEST ID
========================================================= */

function validarRequestId(
  valor: unknown,
): string | undefined {
  if (
    typeof valor !== "string" ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(valor)
  ) {
    return undefined;
  }

  return valor;
}

/* =========================================================
   LEITURA DE CABEÇALHOS NUMÉRICOS
========================================================= */

function lerCabecalhoNumerico(
  cabecalhos: Headers,
  nome: string,
): number | null {
  const valor = cabecalhos.get(nome);

  if (
    valor === null ||
    !/^\d+$/.test(valor)
  ) {
    return null;
  }

  const numero = Number(valor);

  if (
    !Number.isSafeInteger(numero) ||
    numero < 0
  ) {
    return null;
  }

  return numero;
}

/* =========================================================
   LEITURA DO RATE LIMIT
========================================================= */

function obterInformacoesRateLimit(
  cabecalhos: Headers,
): InformacoesRateLimit {
  return {
    limite: lerCabecalhoNumerico(
      cabecalhos,
      "X-RateLimit-Limit",
    ),

    restantes: lerCabecalhoNumerico(
      cabecalhos,
      "X-RateLimit-Remaining",
    ),

    reiniciaEm: lerCabecalhoNumerico(
      cabecalhos,
      "X-RateLimit-Reset",
    ),

    tentarNovamenteEm: lerCabecalhoNumerico(
      cabecalhos,
      "Retry-After",
    ),
  };
}

/* =========================================================
   VALIDAÇÃO DOS METADADOS
========================================================= */

function validarMetadados(
  valor: unknown,
): valor is MetadadosApi {
  if (!objetoValido(valor)) {
    return false;
  }

  return (
    validarRequestId(valor.requestId) !==
      undefined &&
    typeof valor.timestamp === "string" &&
    Number.isFinite(
      Date.parse(valor.timestamp),
    ) &&
    typeof valor.versaoApi === "string" &&
    valor.versaoApi.length > 0 &&
    valor.versaoApi.length <= 30
  );
}

/* =========================================================
   VALIDAÇÃO DA PAGINAÇÃO
========================================================= */

function validarPaginacao(
  valor: unknown,
): valor is PaginacaoApi {
  if (!objetoValido(valor)) {
    return false;
  }

  return (
    typeof valor.limite === "number" &&
    Number.isSafeInteger(valor.limite) &&
    valor.limite > 0 &&
    typeof valor.possuiMais === "boolean" &&
    (
      valor.proximoCursor === undefined ||
      (
        typeof valor.proximoCursor === "string" &&
        valor.proximoCursor.length <= 4096
      )
    )
  );
}

/* =========================================================
   LEITURA SEGURA DA RESPOSTA JSON
========================================================= */

async function lerRespostaJson(
  resposta: Response,
): Promise<unknown> {
  const tipoConteudo =
    resposta.headers.get("Content-Type") ?? "";

  const tipoNormalizado = tipoConteudo
    .split(";")[0]
    .trim()
    .toLowerCase();

  if (
    tipoNormalizado !== "application/json" &&
    !tipoNormalizado.endsWith("+json")
  ) {
    return null;
  }

  const leitor = resposta.body?.getReader();

  if (!leitor) {
    return null;
  }

  const decoder = new TextDecoder();

  let texto = "";

  let tamanhoTotal = 0;

  try {
    while (true) {
      const { done, value } =
        await leitor.read();

      if (done) {
        break;
      }

      tamanhoTotal += value.byteLength;

      if (
        tamanhoTotal >
        CONFIGURACAO_API.tamanhoMaximoRespostaBytes
      ) {
        await leitor.cancel();

        throw new ApiError(
          "ERRO_INTERNO",
          resposta.status,
        );
      }

      texto += decoder.decode(value, {
        stream: true,
      });
    }

    texto += decoder.decode();
  } finally {
    leitor.releaseLock();
  }

  try {
    return JSON.parse(texto) as unknown;
  } catch {
    return null;
  }
}

/* =========================================================
   MAPEAMENTO DE STATUS HTTP
========================================================= */

function codigoPorStatusHttp(
  status: number,
): CodigoErroAutenticacao {
  switch (status) {
    case 400:
    case 409:
    case 413:
    case 415:
    case 422:
      return "DADOS_INVALIDOS";

    case 401:
      return "SESSAO_EXPIRADA";

    case 403:
      return "ACESSO_NEGADO";

    case 408:
    case 504:
      return "TIMEOUT";

    case 429:
      return "LIMITE_REQUISICOES_EXCEDIDO";

    case 502:
    case 503:
      return "SERVICO_INDISPONIVEL";

    default:
      return "ERRO_INTERNO";
  }
}

/* =========================================================
   TRATAMENTO DE FALHAS HTTP
========================================================= */

function tratarFalhaHttp(
  resposta: Response,
  conteudo: unknown,
  rateLimit: InformacoesRateLimit,
): never {
  let codigo = codigoPorStatusHttp(
    resposta.status,
  );

  let codigoBackend: string = codigo;

  let requestId = validarRequestId(
    resposta.headers.get("X-Request-ID"),
  );

  if (objetoValido(conteudo)) {
    if (objetoValido(conteudo.erro)) {
      const codigoRecebido =
        conteudo.erro.codigo;

      if (
        typeof codigoRecebido === "string" &&
        /^[A-Z0-9_]{1,100}$/.test(codigoRecebido)
      ) {
        codigoBackend = codigoRecebido;
      }

      if (codigoErroAuthValido(codigoRecebido)) {
        codigo = codigoRecebido;
      }
    }

    if (objetoValido(conteudo.metadados)) {
      requestId =
        validarRequestId(
          conteudo.metadados.requestId,
        ) ?? requestId;
    }
  }

  throw new ApiError(
    codigo,
    resposta.status,
    requestId,
    rateLimit.tentarNovamenteEm,
    codigoBackend,
  );
}

/* =========================================================
   VALIDAÇÃO DA RESPOSTA DE SUCESSO
========================================================= */

function validarRespostaSucesso<T>(
  conteudo: unknown,
  validador: ValidadorResposta<T>,
): RespostaApi<T> {
  if (
    !objetoValido(conteudo) ||
    conteudo.sucesso !== true ||
    typeof conteudo.mensagem !== "string" ||
    !validarMetadados(conteudo.metadados) ||
    !validador(conteudo.dados)
  ) {
    throw new ApiError(
      "ERRO_INTERNO",
      502,
    );
  }

  const paginacao = conteudo.paginacao;

  if (
    paginacao !== undefined &&
    !validarPaginacao(paginacao)
  ) {
    throw new ApiError(
      "ERRO_INTERNO",
      502,
      conteudo.metadados.requestId,
    );
  }

  return {
    sucesso: true,

    mensagem: conteudo.mensagem,

    dados: conteudo.dados,

    metadados: conteudo.metadados,

    ...(paginacao !== undefined
      ? { paginacao }
      : {}),
  };
}

/* =========================================================
   EXECUÇÃO CENTRALIZADA DA REQUISIÇÃO
========================================================= */

export async function requisitarApi<T>(
  endpoint: string,
  validador: ValidadorResposta<T>,
  opcoes: OpcoesRequisicaoApi = {},
): Promise<ResultadoRequisicaoApi<T>> {
  const metodo = opcoes.metodo ?? "GET";

  validarMetodo(metodo);

  const timeoutMs = validarTimeout(
    opcoes.timeoutMs ??
      configuracaoAplicacao.apiTimeoutMs,
  );

  const url = construirUrl(
    endpoint,
    opcoes.parametros,
  );

  const corpo = serializarCorpo(
    metodo,
    opcoes.dados,
  );

  const controlador = new AbortController();

  let timeoutAtingido = false;

  let identificadorTimeout:
    | ReturnType<typeof setTimeout>
    | undefined;

  const executar = async (): Promise<
    ResultadoRequisicaoApi<T>
  > => {
    const cabecalhos =
      await construirCabecalhos(
        opcoes,
        corpo !== undefined,
      );

    if (controlador.signal.aborted) {
      throw new ApiError(
        "TIMEOUT",
        408,
      );
    }

    let resposta: Response;

    try {
      resposta = await fetch(url, {
        method: metodo,

        headers: cabecalhos,

        ...(corpo !== undefined
          ? { body: corpo }
          : {}),

        signal: controlador.signal,

        cache: "no-store",

        credentials: "omit",

        redirect: "error",

        referrerPolicy: "no-referrer",
      });
    } catch {
      throw new ApiError(
        timeoutAtingido
          ? "TIMEOUT"
          : "ERRO_REDE",
        timeoutAtingido ? 408 : 0,
      );
    }

    const rateLimit =
      obterInformacoesRateLimit(
        resposta.headers,
      );

    if (resposta.status === 204) {
      return {
        statusHttp: resposta.status,

        resposta: null,

        rateLimit,
      };
    }

    const conteudo =
      await lerRespostaJson(resposta);

    if (!resposta.ok) {
      tratarFalhaHttp(
        resposta,
        conteudo,
        rateLimit,
      );
    }

    return {
      statusHttp: resposta.status,

      resposta: validarRespostaSucesso(
        conteudo,
        validador,
      ),

      rateLimit,
    };
  };

  const promessaTimeout = new Promise<never>(
    (_, rejeitar) => {
      identificadorTimeout = setTimeout(() => {
        timeoutAtingido = true;

        controlador.abort();

        rejeitar(
          new ApiError(
            "TIMEOUT",
            408,
          ),
        );
      }, timeoutMs);
    },
  );

  try {
    return await Promise.race([
      executar(),
      promessaTimeout,
    ]);
  } finally {
    if (identificadorTimeout !== undefined) {
      clearTimeout(identificadorTimeout);
    }
  }
}

/* =========================================================
   MÉTODOS SIMPLIFICADOS
========================================================= */

export const api = Object.freeze({
  get<T>(
    endpoint: string,
    validador: ValidadorResposta<T>,
    opcoes: Omit<
      OpcoesRequisicaoApi,
      "metodo" | "dados"
    > = {},
  ) {
    return requisitarApi(
      endpoint,
      validador,
      {
        ...opcoes,
        metodo: "GET",
      },
    );
  },

  post<T>(
    endpoint: string,
    dados: unknown,
    validador: ValidadorResposta<T>,
    opcoes: Omit<
      OpcoesRequisicaoApi,
      "metodo" | "dados"
    > = {},
  ) {
    return requisitarApi(
      endpoint,
      validador,
      {
        ...opcoes,
        metodo: "POST",
        dados,
      },
    );
  },

  put<T>(
    endpoint: string,
    dados: unknown,
    validador: ValidadorResposta<T>,
    opcoes: Omit<
      OpcoesRequisicaoApi,
      "metodo" | "dados"
    > = {},
  ) {
    return requisitarApi(
      endpoint,
      validador,
      {
        ...opcoes,
        metodo: "PUT",
        dados,
      },
    );
  },

  patch<T>(
    endpoint: string,
    dados: unknown,
    validador: ValidadorResposta<T>,
    opcoes: Omit<
      OpcoesRequisicaoApi,
      "metodo" | "dados"
    > = {},
  ) {
    return requisitarApi(
      endpoint,
      validador,
      {
        ...opcoes,
        metodo: "PATCH",
        dados,
      },
    );
  },

  delete<T>(
    endpoint: string,
    validador: ValidadorResposta<T>,
    opcoes: Omit<
      OpcoesRequisicaoApi,
      "metodo"
    > = {},
  ) {
    return requisitarApi(
      endpoint,
      validador,
      {
        ...opcoes,
        metodo: "DELETE",
      },
    );
  },
});