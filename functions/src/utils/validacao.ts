
/* =========================================================
   TIPOS DE VALIDAÇÃO
========================================================= */

export type CodigoErroValidacao =
  | "CAMPO_OBRIGATORIO"
  | "TIPO_INVALIDO"
  | "FORMATO_INVALIDO"
  | "VALOR_INVALIDO"
  | "LIMITE_EXCEDIDO"
  | "CAMPO_NAO_PERMITIDO";

export interface DetalheValidacao {
  campo: string;
  codigo: CodigoErroValidacao;
  mensagem: string;
}

export interface OpcoesTexto {
  minimo?: number;
  maximo?: number;
  permitirVazio?: boolean;
}

export interface OpcoesNumero {
  minimo?: number;
  maximo?: number;
}

export type ResultadoValidacao<T> =
  | {
      sucesso: true;
      dados: T;
    }
  | {
      sucesso: false;
      erros: DetalheValidacao[];
    };

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

export const LIMITES_VALIDACAO = Object.freeze({
  textoCurto: 150,
  textoMedio: 500,
  textoLongo: 10000,
  identificador: 128,
  email: 254,
  quantidade: 1000000,
  valorCentavos: 100000000,
  itensLista: 100,
  camposObjeto: 100,
});

/* =========================================================
   ERRO PERSONALIZADO
========================================================= */

export class ErroValidacao extends Error {
  public readonly detalhes: DetalheValidacao[];

  constructor(detalhes: DetalheValidacao[]) {
    super("Dados inválidos.");

    this.name = "ErroValidacao";
    this.detalhes = detalhes;
  }
}

/* =========================================================
   GERAR ERRO DE VALIDAÇÃO
========================================================= */

function falhar(
  campo: string,
  codigo: CodigoErroValidacao,
  mensagem: string,
): never {
  throw new ErroValidacao([
    {
      campo,
      codigo,
      mensagem,
    },
  ]);
}

/* =========================================================
   VALIDAR CAMPO OBRIGATÓRIO
========================================================= */

export function validarObrigatorio(
  valor: unknown,
  campo: string,
): void {
  if (
    valor === undefined ||
    valor === null ||
    (
      typeof valor === "string" &&
      valor.trim().length === 0
    )
  ) {
    falhar(
      campo,
      "CAMPO_OBRIGATORIO",
      "Campo obrigatório.",
    );
  }
}

/* =========================================================
   VALIDAR TEXTO
========================================================= */

export function validarTexto(
  valor: unknown,
  campo: string,
  opcoes: OpcoesTexto = {},
): string {
  if (typeof valor !== "string") {
    falhar(
      campo,
      "TIPO_INVALIDO",
      "O campo deve ser um texto.",
    );
  }

  const minimo = opcoes.minimo ?? 1;

  const maximo =
    opcoes.maximo ??
    LIMITES_VALIDACAO.textoMedio;

  if (
    !Number.isSafeInteger(minimo) ||
    !Number.isSafeInteger(maximo) ||
    minimo < 0 ||
    maximo < minimo ||
    maximo > LIMITES_VALIDACAO.textoLongo
  ) {
    throw new Error(
      "CONFIGURACAO_VALIDACAO_INVALIDA",
    );
  }

  if (
    valor.length >
    LIMITES_VALIDACAO.textoLongo
  ) {
    falhar(
      campo,
      "LIMITE_EXCEDIDO",
      "Texto acima do limite permitido.",
    );
  }

  const texto = valor
    .normalize("NFC")
    .trim();

  const textoSemQuebras = texto.replace(
    /[\n\r\t]/g,
    "",
  );

  if (/\p{Cc}/u.test(textoSemQuebras)) {
    falhar(
      campo,
      "FORMATO_INVALIDO",
      "O texto contém caracteres inválidos.",
    );
  }

  if (
    texto.length === 0 &&
    opcoes.permitirVazio === true
  ) {
    return "";
  }

  if (
    texto.length === 0 ||
    texto.length < minimo
  ) {
    falhar(
      campo,
      "VALOR_INVALIDO",
      `Informe pelo menos ${minimo} caracteres.`,
    );
  }

  if (texto.length > maximo) {
    falhar(
      campo,
      "LIMITE_EXCEDIDO",
      `Informe no máximo ${maximo} caracteres.`,
    );
  }

  return texto;
}

/* =========================================================
   VALIDAR TEXTO OPCIONAL
========================================================= */

export function validarTextoOpcional(
  valor: unknown,
  campo: string,
  opcoes: OpcoesTexto = {},
): string | undefined {
  if (valor === undefined) {
    return undefined;
  }

  return validarTexto(
    valor,
    campo,
    opcoes,
  );
}

/* =========================================================
   VALIDAR IDENTIFICADOR
========================================================= */

export function validarIdentificador(
  valor: unknown,
  campo: string,
): string {
  if (
    typeof valor !== "string" ||
    valor.length === 0 ||
    valor.length >
      LIMITES_VALIDACAO.identificador ||
    !/^[a-zA-Z0-9_-]+$/.test(valor) ||
    /^__.*__$/.test(valor)
  ) {
    falhar(
      campo,
      "FORMATO_INVALIDO",
      "Identificador inválido.",
    );
  }

  return valor;
}

/* =========================================================
   VALIDAR E-MAIL
========================================================= */

export function validarEmail(
  valor: unknown,
  campo = "email",
): string {
  const email = validarTexto(
    valor,
    campo,
    {
      minimo: 3,
      maximo: LIMITES_VALIDACAO.email,
    },
  );

  const formatoEmail =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!formatoEmail.test(email)) {
    falhar(
      campo,
      "FORMATO_INVALIDO",
      "Endereço de e-mail inválido.",
    );
  }

  const separador = email.lastIndexOf("@");

  const parteLocal = email.slice(
    0,
    separador,
  );

  const dominio = email
    .slice(separador + 1)
    .toLowerCase();

  return `${parteLocal}@${dominio}`;
}

/* =========================================================
   VALIDAR NÚMERO
========================================================= */

export function validarNumero(
  valor: unknown,
  campo: string,
  opcoes: OpcoesNumero = {},
): number {
  if (
    typeof valor !== "number" ||
    !Number.isFinite(valor)
  ) {
    falhar(
      campo,
      "TIPO_INVALIDO",
      "Informe um número válido.",
    );
  }

  const minimo =
    opcoes.minimo ??
    -Number.MAX_SAFE_INTEGER;

  const maximo =
    opcoes.maximo ??
    Number.MAX_SAFE_INTEGER;

  if (
    !Number.isFinite(minimo) ||
    !Number.isFinite(maximo) ||
    minimo > maximo
  ) {
    throw new Error(
      "CONFIGURACAO_VALIDACAO_INVALIDA",
    );
  }

  if (
    valor < minimo ||
    valor > maximo
  ) {
    falhar(
      campo,
      "VALOR_INVALIDO",
      `O valor deve estar entre ${minimo} e ${maximo}.`,
    );
  }

  return valor;
}

/* =========================================================
   VALIDAR NÚMERO INTEIRO
========================================================= */

export function validarInteiro(
  valor: unknown,
  campo: string,
  opcoes: OpcoesNumero = {},
): number {
  const numero = validarNumero(
    valor,
    campo,
    opcoes,
  );

  if (!Number.isSafeInteger(numero)) {
    falhar(
      campo,
      "VALOR_INVALIDO",
      "Informe um número inteiro válido.",
    );
  }

  return numero;
}

/* =========================================================
   VALIDAR QUANTIDADE
========================================================= */

export function validarQuantidade(
  valor: unknown,
  campo = "quantidade",
  minimo = 0,
): number {
  if (
    !Number.isSafeInteger(minimo) ||
    minimo < 0
  ) {
    throw new Error(
      "CONFIGURACAO_VALIDACAO_INVALIDA",
    );
  }

  return validarInteiro(
    valor,
    campo,
    {
      minimo,

      maximo:
        LIMITES_VALIDACAO.quantidade,
    },
  );
}

/* =========================================================
   VALIDAR VALOR MONETÁRIO EM CENTAVOS
========================================================= */

export function validarValorCentavos(
  valor: unknown,
  campo = "valorCentavos",
): number {
  return validarInteiro(
    valor,
    campo,
    {
      minimo: 0,

      maximo:
        LIMITES_VALIDACAO.valorCentavos,
    },
  );
}

/* =========================================================
   VALIDAR BOOLEANO
========================================================= */

export function validarBooleano(
  valor: unknown,
  campo: string,
): boolean {
  if (typeof valor !== "boolean") {
    falhar(
      campo,
      "TIPO_INVALIDO",
      "Informe verdadeiro ou falso.",
    );
  }

  return valor;
}

/* =========================================================
   VALIDAR OPÇÃO PERMITIDA
========================================================= */

export function validarOpcao<T extends string>(
  valor: unknown,
  campo: string,
  opcoesPermitidas: readonly T[],
): T {
  const opcao = opcoesPermitidas.find(
    (item) => item === valor,
  );

  if (opcao === undefined) {
    falhar(
      campo,
      "VALOR_INVALIDO",
      "Opção não permitida.",
    );
  }

  return opcao;
}

/* =========================================================
   VALIDAR OBJETO
========================================================= */

export function validarObjeto(
  valor: unknown,
  campo = "dados",
): Record<string, unknown> {
  if (
    typeof valor !== "object" ||
    valor === null ||
    Array.isArray(valor)
  ) {
    falhar(
      campo,
      "TIPO_INVALIDO",
      "Informe um objeto válido.",
    );
  }

  const prototipo =
    Object.getPrototypeOf(valor);

  if (
    prototipo !== Object.prototype &&
    prototipo !== null
  ) {
    falhar(
      campo,
      "FORMATO_INVALIDO",
      "Objeto não permitido.",
    );
  }

  const chaves = Reflect.ownKeys(valor);

  if (
    chaves.length >
    LIMITES_VALIDACAO.camposObjeto
  ) {
    falhar(
      campo,
      "LIMITE_EXCEDIDO",
      "Quantidade de campos excedida.",
    );
  }

  const resultado: Record<string, unknown> = {};

  for (const chave of chaves) {
    if (
      typeof chave !== "string" ||
      chave === "__proto__" ||
      chave === "constructor" ||
      chave === "prototype"
    ) {
      falhar(
        campo,
        "CAMPO_NAO_PERMITIDO",
        "Objeto contém campos não permitidos.",
      );
    }

    const descritor =
      Object.getOwnPropertyDescriptor(
        valor,
        chave,
      );

    if (
      !descritor ||
      !("value" in descritor) ||
      !descritor.enumerable
    ) {
      falhar(
        campo,
        "FORMATO_INVALIDO",
        "Propriedade não permitida.",
      );
    }

    Object.defineProperty(
      resultado,
      chave,
      {
        value: descritor.value,
        enumerable: true,
        writable: true,
        configurable: true,
      },
    );
  }

  return resultado;
}

/* =========================================================
   VALIDAR CAMPOS PERMITIDOS
========================================================= */

export function validarCamposPermitidos(
  dados: Record<string, unknown>,
  camposPermitidos: readonly string[],
): void {
  const permitidos = new Set(
    camposPermitidos,
  );

  for (const campo of Object.keys(dados)) {
    if (!permitidos.has(campo)) {
      falhar(
        "dados",
        "CAMPO_NAO_PERMITIDO",
        "A requisição contém campos não permitidos.",
      );
    }
  }
}

/* =========================================================
   VALIDAR LISTA
========================================================= */

export function validarLista<T>(
  valor: unknown,
  campo: string,
  validarItem: (
    item: unknown,
    indice: number,
  ) => T,
  maximo = LIMITES_VALIDACAO.itensLista,
): T[] {
  if (
    !Number.isSafeInteger(maximo) ||
    maximo < 0 ||
    maximo > LIMITES_VALIDACAO.itensLista
  ) {
    throw new Error(
      "CONFIGURACAO_VALIDACAO_INVALIDA",
    );
  }

  if (!Array.isArray(valor)) {
    falhar(
      campo,
      "TIPO_INVALIDO",
      "Informe uma lista válida.",
    );
  }

  if (valor.length > maximo) {
    falhar(
      campo,
      "LIMITE_EXCEDIDO",
      "Quantidade máxima de itens excedida.",
    );
  }

  return Array.from(
    valor,
    (item, indice) =>
      validarItem(item, indice),
  );
}

/* =========================================================
   VALIDAR URL HTTPS
========================================================= */

export function validarUrlHttps(
  valor: unknown,
  campo: string,
  dominiosPermitidos: readonly string[],
): string {
  const texto = validarTexto(
    valor,
    campo,
    {
      maximo: 2048,
    },
  );

  let url: URL;

  try {
    url = new URL(texto);
  } catch {
    return falhar(
      campo,
      "FORMATO_INVALIDO",
      "URL inválida.",
    );
  }

  if (
    url.protocol !== "https:" ||
    url.username !== "" ||
    url.password !== "" ||
    url.port !== ""
  ) {
    falhar(
      campo,
      "FORMATO_INVALIDO",
      "URL não permitida.",
    );
  }

  const dominio =
    url.hostname.toLowerCase();

  const autorizado =
    dominiosPermitidos.some(
      (permitido) =>
        dominio === permitido.toLowerCase(),
    );

  if (!autorizado) {
    falhar(
      campo,
      "VALOR_INVALIDO",
      "Domínio não autorizado.",
    );
  }

  return url.toString();
}

/* =========================================================
   EXECUTAR VALIDAÇÃO
========================================================= */

export function executarValidacao<T>(
  operacao: () => T,
): ResultadoValidacao<T> {
  try {
    return {
      sucesso: true,
      dados: operacao(),
    };
  } catch (erro: unknown) {
    if (erro instanceof ErroValidacao) {
      return {
        sucesso: false,
        erros: erro.detalhes,
      };
    }

    throw erro;
  }
}
