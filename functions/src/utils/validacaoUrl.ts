
import { lookup } from "node:dns/promises";

import { isIP, BlockList } from "node:net";

import { domainToASCII } from "node:url";

import type {
  CodigoErroImportacao,
} from "../types/importacaoProduto";

/* =========================================================
   CONFIGURAÇÕES DE SEGURANÇA
========================================================= */

export const CONFIGURACAO_VALIDACAO_URL =
  Object.freeze({
    tamanhoMaximoUrl: 4096,

    tamanhoMaximoDominio: 253,

    maximoDominiosPermitidos: 100,

    maximoEnderecosDns: 32,

    timeoutDnsMs: 3000,
  });

/* =========================================================
   TIPOS DE ERROS
========================================================= */

export type CodigoErroValidacaoUrl = Extract<
  CodigoErroImportacao,
  | "URL_INVALIDA"
  | "PROTOCOLO_NAO_PERMITIDO"
  | "DOMINIO_NAO_AUTORIZADO"
  | "DESTINO_NAO_PERMITIDO"
  | "REDIRECIONAMENTO_NAO_PERMITIDO"
  | "TEMPO_LIMITE_EXCEDIDO"
  | "ACESSO_EXTERNO_NEGADO"
  | "ERRO_INTERNO"
>;

/* =========================================================
   ENDEREÇO IP VALIDADO
========================================================= */

export interface EnderecoIpValidado {
  readonly endereco: string;

  readonly familia: 4 | 6;
}

/* =========================================================
   URL VALIDADA

   A URL validada não autoriza uma nova resolução DNS
   durante o estabelecimento da conexão HTTP.
========================================================= */

export interface UrlValidada {
  readonly url: string;

  readonly dominio: string;

  readonly protocolo: "https:";

  readonly porta: 443;

  readonly caminho: string;

  readonly consulta: string;
}

/* =========================================================
   DESTINO VALIDADO

   O cliente HTTP deverá conectar-se exclusivamente
   a um dos endereços IP previamente validados.
========================================================= */

export interface DestinoUrlValidado extends UrlValidada {
  readonly enderecos:
    readonly EnderecoIpValidado[];
}

/* =========================================================
   OPÇÕES DE VALIDAÇÃO
========================================================= */

export interface OpcoesValidacaoUrl {
  readonly dominiosPermitidos:
    readonly string[];

  readonly signal?: AbortSignal;

  readonly timeoutDnsMs?: number;
}

/* =========================================================
   RESULTADO DA VALIDAÇÃO
========================================================= */

export interface FalhaValidacaoUrl {
  readonly sucesso: false;

  readonly codigo: CodigoErroValidacaoUrl;

  readonly mensagem: string;
}

export type ResultadoValidacaoUrl =
  | {
      readonly sucesso: true;

      readonly dados: UrlValidada;
    }
  | FalhaValidacaoUrl;

export type ResultadoValidacaoDestino =
  | {
      readonly sucesso: true;

      readonly dados: DestinoUrlValidado;
    }
  | FalhaValidacaoUrl;

/* =========================================================
   DOMÍNIOS E SUFIXOS PROIBIDOS
========================================================= */

const DOMINIOS_PROIBIDOS = Object.freeze([
  "localhost",

  "metadata",

  "metadata.google.internal",

  "instance-data",

  "instance-data.ec2.internal",

  "kubernetes.default.svc",

  "host.docker.internal",

  "gateway.docker.internal",
]);

const SUFIXOS_PROIBIDOS = Object.freeze([
  ".localhost",

  ".local",

  ".internal",

  ".lan",

  ".home",

  ".home.arpa",

  ".corp",

  ".test",

  ".invalid",

  ".example",

  ".onion",

  ".alt",

  ".arpa",
]);

/* =========================================================
   INTERVALOS IPV4 PROIBIDOS

   Política conservadora: bloquear endereços privados,
   reservados, especiais, multicast e não roteáveis.
========================================================= */

const IPV4_PROIBIDOS = new BlockList();

IPV4_PROIBIDOS.addSubnet("0.0.0.0", 8, "ipv4");

IPV4_PROIBIDOS.addSubnet("10.0.0.0", 8, "ipv4");

IPV4_PROIBIDOS.addSubnet("100.64.0.0", 10, "ipv4");

IPV4_PROIBIDOS.addSubnet("127.0.0.0", 8, "ipv4");

IPV4_PROIBIDOS.addSubnet("169.254.0.0", 16, "ipv4");

IPV4_PROIBIDOS.addSubnet("172.16.0.0", 12, "ipv4");

IPV4_PROIBIDOS.addSubnet("192.0.0.0", 24, "ipv4");

IPV4_PROIBIDOS.addSubnet("192.0.2.0", 24, "ipv4");

IPV4_PROIBIDOS.addSubnet("192.88.99.0", 24, "ipv4");

IPV4_PROIBIDOS.addSubnet("192.168.0.0", 16, "ipv4");

IPV4_PROIBIDOS.addSubnet("198.18.0.0", 15, "ipv4");

IPV4_PROIBIDOS.addSubnet("198.51.100.0", 24, "ipv4");

IPV4_PROIBIDOS.addSubnet("203.0.113.0", 24, "ipv4");

IPV4_PROIBIDOS.addSubnet("224.0.0.0", 4, "ipv4");

IPV4_PROIBIDOS.addSubnet("240.0.0.0", 4, "ipv4");

/* =========================================================
   INTERVALOS IPV6

   Somente endereços dentro do espaço global unicast
   2000::/3 serão considerados candidatos.

   Intervalos especiais dentro desse espaço também
   serão bloqueados.
========================================================= */

const IPV6_GLOBAL = new BlockList();

IPV6_GLOBAL.addSubnet("2000::", 3, "ipv6");

const IPV6_PROIBIDOS = new BlockList();

IPV6_PROIBIDOS.addSubnet("2001::", 23, "ipv6");

IPV6_PROIBIDOS.addSubnet("2001:db8::", 32, "ipv6");

IPV6_PROIBIDOS.addSubnet("2002::", 16, "ipv6");

IPV6_PROIBIDOS.addSubnet("3fff::", 20, "ipv6");

/* =========================================================
   CONSTRUIR RESULTADO DE FALHA
========================================================= */

function falhaValidacao(
  codigo: CodigoErroValidacaoUrl,
  mensagem: string
): FalhaValidacaoUrl {
  return {
    sucesso: false,

    codigo,

    mensagem,
  };
}

/* =========================================================
   VERIFICAR CARACTERES PROIBIDOS

   Impede caracteres de controle, espaços não
   codificados e barras invertidas.
========================================================= */

function possuiCaracteresProibidos(
  valor: string
): boolean {
  return (
    /\s/u.test(valor) ||
    Array.from(valor).some((caractere) => {
      const codigo = caractere.charCodeAt(0);

      return (
        codigo <= 31 ||
        (codigo >= 127 && codigo <= 159)
      );
    }) ||
    valor.includes("\\")
  );
}

/* =========================================================
   VERIFICAR DOMÍNIO PROIBIDO
========================================================= */

function dominioProibido(
  dominio: string
): boolean {
  if (
    DOMINIOS_PROIBIDOS.some(
      (item) => item === dominio
    )
  ) {
    return true;
  }

  return SUFIXOS_PROIBIDOS.some(
    (sufixo) => dominio.endsWith(sufixo)
  );
}

/* =========================================================
   NORMALIZAR DOMÍNIO

   Converte domínios internacionais para ASCII
   e impede endereços IP literais.
========================================================= */

export function normalizarDominioUrl(
  valor: unknown
): string | null {
  if (typeof valor !== "string") {
    return null;
  }

  if (
    valor.length === 0 ||
    valor.length >
      CONFIGURACAO_VALIDACAO_URL.tamanhoMaximoDominio ||
    possuiCaracteresProibidos(valor)
  ) {
    return null;
  }

  if (
    valor.includes("/") ||
    valor.includes(":") ||
    valor.includes("@") ||
    valor.includes("?") ||
    valor.includes("#") ||
    valor.includes("*") ||
    valor.includes("%") ||
    valor.includes("[") ||
    valor.includes("]")
  ) {
    return null;
  }

  let dominio: string;

  try {
    dominio = domainToASCII(valor)
      .toLowerCase()
      .replace(/\.$/, "");
  } catch {
    return null;
  }

  if (
    dominio.length === 0 ||
    dominio.length >
      CONFIGURACAO_VALIDACAO_URL.tamanhoMaximoDominio
  ) {
    return null;
  }

  if (isIP(dominio) !== 0) {
    return null;
  }

  if (dominioProibido(dominio)) {
    return null;
  }

  const partes = dominio.split(".");

  if (partes.length < 2) {
    return null;
  }

  const partesValidas = partes.every(
    (parte) =>
      parte.length >= 1 &&
      parte.length <= 63 &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(
        parte
      )
  );

  if (!partesValidas) {
    return null;
  }

  const ultimaParte =
    partes[partes.length - 1];

  if (!/[a-z]/.test(ultimaParte)) {
    return null;
  }

  return dominio;
}

/* =========================================================
   VALIDAR LISTA DE DOMÍNIOS

   Não permite curingas.

   Todos os subdomínios precisam ser autorizados
   individualmente.
========================================================= */

export function normalizarDominiosPermitidos(
  valores: unknown
): string[] | null {
  if (
    !Array.isArray(valores) ||
    valores.length === 0 ||
    valores.length >
      CONFIGURACAO_VALIDACAO_URL.maximoDominiosPermitidos
  ) {
    return null;
  }

  const dominios = new Set<string>();

  for (const valor of valores) {
    const dominio =
      normalizarDominioUrl(valor);

    if (!dominio) {
      return null;
    }

    if (dominios.has(dominio)) {
      return null;
    }

    dominios.add(dominio);
  }

  return Array.from(dominios);
}

/* =========================================================
   VERIFICAR AUTORIZAÇÃO DO DOMÍNIO
========================================================= */

export function dominioUrlAutorizado(
  dominio: string,
  dominiosPermitidos: readonly string[]
): boolean {
  const dominioNormalizado =
    normalizarDominioUrl(dominio);

  if (!dominioNormalizado) {
    return false;
  }

  const permitidos =
    normalizarDominiosPermitidos(
      dominiosPermitidos
    );

  if (!permitidos) {
    return false;
  }

  return permitidos.includes(
    dominioNormalizado
  );
}

/* =========================================================
   VERIFICAR ENDEREÇO IPV4
========================================================= */

function enderecoIpv4Publico(
  endereco: string
): boolean {
  if (isIP(endereco) !== 4) {
    return false;
  }

  try {
    return !IPV4_PROIBIDOS.check(
      endereco,
      "ipv4"
    );
  } catch {
    return false;
  }
}

/* =========================================================
   VERIFICAR ENDEREÇO IPV6

   Bloqueia também IPv4 mapeado em IPv6,
   loopback, link-local, ULA e NAT64 fora
   do intervalo global permitido.
========================================================= */

function enderecoIpv6Publico(
  endereco: string
): boolean {
  if (
    endereco.includes("%") ||
    isIP(endereco) !== 6
  ) {
    return false;
  }

  try {
    if (
      !IPV6_GLOBAL.check(
        endereco,
        "ipv6"
      )
    ) {
      return false;
    }

    return !IPV6_PROIBIDOS.check(
      endereco,
      "ipv6"
    );
  } catch {
    return false;
  }
}

/* =========================================================
   VERIFICAR ENDEREÇO IP PÚBLICO
========================================================= */

export function enderecoIpPublico(
  endereco: unknown
): boolean {
  if (
    typeof endereco !== "string" ||
    endereco.length === 0 ||
    endereco.length > 64 ||
    possuiCaracteresProibidos(endereco)
  ) {
    return false;
  }

  const familia = isIP(endereco);

  if (familia === 4) {
    return enderecoIpv4Publico(endereco);
  }

  if (familia === 6) {
    return enderecoIpv6Publico(endereco);
  }

  return false;
}

/* =========================================================
   VALIDAR ESTRUTURA DA URL

   Não realiza comunicação externa.

   Regras:
   - HTTPS obrigatório;
   - porta 443;
   - sem credenciais na URL;
   - sem fragmentos;
   - sem IP literal;
   - domínio previamente autorizado.
========================================================= */

export function validarUrlExterna(
  valor: unknown,
  dominiosPermitidos: readonly string[]
): ResultadoValidacaoUrl {
  if (
    typeof valor !== "string" ||
    valor.length === 0 ||
    valor.length >
      CONFIGURACAO_VALIDACAO_URL.tamanhoMaximoUrl ||
    possuiCaracteresProibidos(valor)
  ) {
    return falhaValidacao(
      "URL_INVALIDA",
      "Informe uma URL válida."
    );
  }

  let endereco: URL;

  try {
    endereco = new URL(valor);
  } catch {
    return falhaValidacao(
      "URL_INVALIDA",
      "Não foi possível interpretar a URL."
    );
  }

  if (endereco.protocol !== "https:") {
    return falhaValidacao(
      "PROTOCOLO_NAO_PERMITIDO",
      "Somente endereços HTTPS são permitidos."
    );
  }

  if (!/^https:\/\//i.test(valor)) {
    return falhaValidacao(
      "URL_INVALIDA",
      "O formato do endereço não é permitido."
    );
  }

  const autoridade = valor
    .slice(valor.indexOf("://") + 3)
    .split(/[/?#]/, 1)[0];

  if (
    !autoridade ||
    autoridade.includes("@") ||
    autoridade.includes("%")
  ) {
    return falhaValidacao(
      "URL_INVALIDA",
      "A autoridade da URL não é permitida."
    );
  }

  if (
    endereco.username !== "" ||
    endereco.password !== ""
  ) {
    return falhaValidacao(
      "URL_INVALIDA",
      "Credenciais na URL não são permitidas."
    );
  }

  if (
    endereco.port !== "" &&
    endereco.port !== "443"
  ) {
    return falhaValidacao(
      "DESTINO_NAO_PERMITIDO",
      "A porta de destino não é permitida."
    );
  }

  if (
    endereco.hash !== "" ||
    valor.includes("#")
  ) {
    return falhaValidacao(
      "URL_INVALIDA",
      "Fragmentos na URL não são permitidos."
    );
  }

  const hostname = endereco.hostname
    .replace(/^\[/, "")
    .replace(/\]$/, "");

  if (isIP(hostname) !== 0) {
    return falhaValidacao(
      "DESTINO_NAO_PERMITIDO",
      "Endereços IP diretos não são permitidos."
    );
  }

  const dominio =
    normalizarDominioUrl(hostname);

  if (!dominio) {
    return falhaValidacao(
      "DESTINO_NAO_PERMITIDO",
      "O domínio de destino não é permitido."
    );
  }

  if (
    !dominioUrlAutorizado(
      dominio,
      dominiosPermitidos
    )
  ) {
    return falhaValidacao(
      "DOMINIO_NAO_AUTORIZADO",
      "O domínio não está autorizado para importação."
    );
  }

  endereco.hostname = dominio;

  endereco.port = "";

  if (
    endereco.href.length >
      CONFIGURACAO_VALIDACAO_URL.tamanhoMaximoUrl
  ) {
    return falhaValidacao(
      "URL_INVALIDA",
      "A URL excede o tamanho permitido."
    );
  }

  return {
    sucesso: true,

    dados: Object.freeze({
      url: endereco.href,

      dominio,

      protocolo: "https:" as const,

      porta: 443 as const,

      caminho: endereco.pathname,

      consulta: endereco.search,
    }),
  };
}

/* =========================================================
   ERRO INTERNO DE RESOLUÇÃO DNS
========================================================= */

class ErroResolucaoDns extends Error {
  constructor(
    public readonly codigo:
      CodigoErroValidacaoUrl
  ) {
    super(codigo);

    this.name = "ErroResolucaoDns";
  }
}

/* =========================================================
   VALIDAR TIMEOUT DNS
========================================================= */

function obterTimeoutDns(
  valor?: number
): number {
  const padrao =
    CONFIGURACAO_VALIDACAO_URL.timeoutDnsMs;

  if (
    typeof valor !== "number" ||
    !Number.isSafeInteger(valor) ||
    valor < 1
  ) {
    return padrao;
  }

  return Math.min(valor, padrao);
}

/* =========================================================
   RESOLVER DNS COM LIMITE DE TEMPO

   O timeout interrompe a espera pelo resultado.

   A operação DNS subjacente poderá continuar
   até ser concluída pelo sistema operacional.
========================================================= */

async function resolverDnsComTimeout(
  dominio: string,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<
  Array<{
    address: string;

    family: number;
  }>
> {
  if (signal?.aborted) {
    throw new ErroResolucaoDns(
      "ACESSO_EXTERNO_NEGADO"
    );
  }

  return new Promise((resolve, reject) => {
    let finalizado = false;

    function limpar(): void {
      clearTimeout(temporizador);

      signal?.removeEventListener(
        "abort",
        cancelar
      );
    }

    function rejeitar(
      erro: unknown
    ): void {
      if (finalizado) {
        return;
      }

      finalizado = true;

      limpar();

      reject(erro);
    }

    function cancelar(): void {
      rejeitar(
        new ErroResolucaoDns(
          "ACESSO_EXTERNO_NEGADO"
        )
      );
    }

    const temporizador = setTimeout(() => {
      rejeitar(
        new ErroResolucaoDns(
          "TEMPO_LIMITE_EXCEDIDO"
        )
      );
    }, timeoutMs);

    signal?.addEventListener(
      "abort",
      cancelar,
      { once: true }
    );

    if (signal?.aborted) {
      cancelar();

      return;
    }

    void lookup(dominio, {
      all: true,

      family: 0,

      order: "verbatim",
    })
      .then((enderecos) => {
        if (finalizado) {
          return;
        }

        finalizado = true;

        limpar();

        resolve(enderecos);
      })
      .catch(rejeitar);
  });
}

/* =========================================================
   VALIDAR ENDEREÇOS RETORNADOS PELO DNS

   Se qualquer endereço for privado, reservado
   ou inválido, todo o destino será recusado.

   Não selecionar apenas os endereços públicos
   de uma resposta DNS suspeita.
========================================================= */

function validarEnderecosDns(
  enderecos: Array<{
    address: string;

    family: number;
  }>
): EnderecoIpValidado[] | null {
  if (
    !Array.isArray(enderecos) ||
    enderecos.length === 0 ||
    enderecos.length >
      CONFIGURACAO_VALIDACAO_URL.maximoEnderecosDns
  ) {
    return null;
  }

  const resultado: EnderecoIpValidado[] = [];

  const identificados = new Set<string>();

  for (const item of enderecos) {
    if (
      item.family !== 4 &&
      item.family !== 6
    ) {
      return null;
    }

    if (
      isIP(item.address) !== item.family ||
      !enderecoIpPublico(item.address)
    ) {
      return null;
    }

    const chave =
      `${item.family}:${item.address}`;

    if (identificados.has(chave)) {
      continue;
    }

    identificados.add(chave);

    resultado.push(
      Object.freeze({
        endereco: item.address,

        familia: item.family,
      })
    );
  }

  return resultado.length > 0
    ? resultado
    : null;
}

/* =========================================================
   VALIDAR DESTINO COMPLETO

   Etapas:
   1. Validar a estrutura da URL.
   2. Verificar o domínio autorizado.
   3. Resolver DNS.
   4. Validar todos os endereços IP.
   5. Retornar os endereços permitidos.

   O cliente HTTP deverá utilizar os endereços
   retornados sem realizar nova resolução DNS.
========================================================= */

export async function validarDestinoUrl(
  valor: unknown,
  opcoes: OpcoesValidacaoUrl
): Promise<ResultadoValidacaoDestino> {
  if (opcoes.signal?.aborted) {
    return falhaValidacao(
      "ACESSO_EXTERNO_NEGADO",
      "A validação foi cancelada."
    );
  }

  const resultadoUrl = validarUrlExterna(
    valor,
    opcoes.dominiosPermitidos
  );

  if (!resultadoUrl.sucesso) {
    return resultadoUrl;
  }

  try {
    const timeout = obterTimeoutDns(
      opcoes.timeoutDnsMs
    );

    const enderecosDns =
      await resolverDnsComTimeout(
        resultadoUrl.dados.dominio,
        timeout,
        opcoes.signal
      );

    if (opcoes.signal?.aborted) {
      return falhaValidacao(
        "ACESSO_EXTERNO_NEGADO",
        "A validação foi cancelada."
      );
    }

    const enderecos =
      validarEnderecosDns(enderecosDns);

    if (!enderecos) {
      return falhaValidacao(
        "DESTINO_NAO_PERMITIDO",
        "O destino não atende à política de segurança."
      );
    }

    return {
      sucesso: true,

      dados: Object.freeze({
        ...resultadoUrl.dados,

        enderecos: Object.freeze(
          enderecos
        ),
      }),
    };
  } catch (erro) {
    if (erro instanceof ErroResolucaoDns) {
      return falhaValidacao(
        erro.codigo,
        erro.codigo === "TEMPO_LIMITE_EXCEDIDO"
          ? "Tempo limite de resolução do domínio excedido."
          : "A validação do destino foi interrompida."
      );
    }

    return falhaValidacao(
      "ACESSO_EXTERNO_NEGADO",
      "Não foi possível validar o destino externo."
    );
  }
}

/* =========================================================
   RESOLVER URL DE REDIRECIONAMENTO

   Aceita endereços relativos e absolutos.

   A nova URL ainda deverá passar pela validação
   completa de domínio e DNS.
========================================================= */

export function resolverUrlRedirecionamento(
  urlAtual: string,
  localizacao: unknown,
  dominiosPermitidos: readonly string[]
): ResultadoValidacaoUrl {
  if (
    typeof localizacao !== "string" ||
    localizacao.length === 0 ||
    localizacao.length >
      CONFIGURACAO_VALIDACAO_URL.tamanhoMaximoUrl ||
    possuiCaracteresProibidos(localizacao)
  ) {
    return falhaValidacao(
      "REDIRECIONAMENTO_NAO_PERMITIDO",
      "O redirecionamento recebido é inválido."
    );
  }

  const base = validarUrlExterna(
    urlAtual,
    dominiosPermitidos
  );

  if (!base.sucesso) {
    return falhaValidacao(
      "REDIRECIONAMENTO_NAO_PERMITIDO",
      "A origem do redirecionamento é inválida."
    );
  }

  try {
    const destino = new URL(
      localizacao,
      base.dados.url
    );

    const resultado = validarUrlExterna(
      destino.href,
      dominiosPermitidos
    );

    if (!resultado.sucesso) {
      return falhaValidacao(
        "REDIRECIONAMENTO_NAO_PERMITIDO",
        "O destino do redirecionamento não é autorizado."
      );
    }

    return resultado;
  } catch {
    return falhaValidacao(
      "REDIRECIONAMENTO_NAO_PERMITIDO",
      "Não foi possível interpretar o redirecionamento."
    );
  }
}

/* =========================================================
   VALIDAR DESTINO DE REDIRECIONAMENTO

   Realiza uma nova validação completa,
   inclusive resolução DNS.
========================================================= */

export async function validarDestinoRedirecionamento(
  urlAtual: string,
  localizacao: unknown,
  opcoes: OpcoesValidacaoUrl
): Promise<ResultadoValidacaoDestino> {
  const resultado =
    resolverUrlRedirecionamento(
      urlAtual,
      localizacao,
      opcoes.dominiosPermitidos
    );

  if (!resultado.sucesso) {
    return resultado;
  }

  return validarDestinoUrl(
    resultado.dados.url,
    opcoes
  );
}
