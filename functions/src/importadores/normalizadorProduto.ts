
/* =========================================================
   NORMALIZADOR DE PRODUTOS — INNIGER

   Responsável pela normalização de informações
   provenientes de fornecedores externos.

   Este módulo não realiza:
   - requisições externas;
   - operações no Firestore;
   - publicação de produtos;
   - alterações de estoque próprio;
   - definição automática de preços de venda.
========================================================= */

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

export const CONFIGURACAO_NORMALIZADOR =
  Object.freeze({
    tamanhoMaximoTextoEntrada: 100000,

    tamanhoMaximoNome: 250,

    tamanhoMaximoMarca: 120,

    tamanhoMaximoSku: 100,

    tamanhoMaximoReferencia: 150,

    tamanhoMaximoSlug: 180,

    tamanhoMaximoDescricaoCurta: 1000,

    tamanhoMaximoDescricao: 30000,

    tamanhoMaximoAtributo: 1000,

    tamanhoMaximoUrl: 4096,

    maximoImagens: 20,

    maximoAtributos: 100,

    maximoItensLista: 100,

    precoMaximoCentavos: 100000000,

    pesoMaximoGramas: 1000000,

    dimensaoMaximaMilimetros: 100000,

    estoqueMaximo: 10000000,
  });

/* =========================================================
   TIPOS AUXILIARES
========================================================= */

export type FormatoNumero =
  | "pt-BR"
  | "en-US";

export type UnidadePeso =
  | "mg"
  | "g"
  | "kg";

export type UnidadeDimensao =
  | "mm"
  | "cm"
  | "m";

export type DisponibilidadeNormalizada =
  | "disponivel"
  | "indisponivel"
  | "sob_encomenda"
  | "pre_venda"
  | "desconhecida";

export interface OpcoesNormalizacaoNumero {
  readonly formato?: FormatoNumero;

  readonly permitirNegativo?: boolean;
}

export interface AtributoNormalizado {
  readonly nome: string;

  readonly valor: string;
}

export interface ImagemNormalizada {
  readonly url: string;

  readonly alt: string | null;

  readonly ordem: number;
}

export interface DimensoesNormalizadas {
  readonly pesoGramas: number | null;

  readonly alturaMilimetros: number | null;

  readonly larguraMilimetros: number | null;

  readonly comprimentoMilimetros: number | null;
}

/* =========================================================
   ENTIDADES HTML CONHECIDAS

   A conversão é limitada a entidades comuns.
   Não substitui um parser HTML completo.
========================================================= */

const ENTIDADES_HTML: Readonly<
  Record<string, string>
> = Object.freeze({
  amp: "&",

  lt: "<",

  gt: ">",

  quot: "\"",

  apos: "'",

  nbsp: " ",

  ndash: "–",

  mdash: "—",

  hellip: "…",

  copy: "©",

  reg: "®",

  trade: "™",

  deg: "°",

  times: "×",

  bull: "•",

  aacute: "á",

  agrave: "à",

  acirc: "â",

  atilde: "ã",

  eacute: "é",

  ecirc: "ê",

  iacute: "í",

  oacute: "ó",

  ocirc: "ô",

  otilde: "õ",

  uacute: "ú",

  ccedil: "ç",

  Aacute: "Á",

  Agrave: "À",

  Acirc: "Â",

  Atilde: "Ã",

  Eacute: "É",

  Ecirc: "Ê",

  Iacute: "Í",

  Oacute: "Ó",

  Ocirc: "Ô",

  Otilde: "Õ",

  Uacute: "Ú",

  Ccedil: "Ç",
});

/* =========================================================
   VALIDAR OBJETO
========================================================= */

function objetoValido(
  valor: unknown
): valor is Record<string, unknown> {
  return (
    typeof valor === "object" &&
    valor !== null &&
    !Array.isArray(valor)
  );
}

/* =========================================================
   VALIDAR LIMITE DE TEXTO
========================================================= */

function limiteTextoValido(
  limite: number
): boolean {
  return (
    Number.isSafeInteger(limite) &&
    limite > 0 &&
    limite <=
      CONFIGURACAO_NORMALIZADOR
        .tamanhoMaximoTextoEntrada
  );
}

/* =========================================================
   DECODIFICAR ENTIDADES HTML
========================================================= */

export function decodificarEntidadesHtml(
  valor: string
): string {
  return valor.replace(
    /&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g,

    (
      correspondencia: string,
      entidade: string
    ): string => {
      if (entidade.startsWith("#")) {
        const hexadecimal =
          entidade.startsWith("#x");

        const codigo = Number.parseInt(
          entidade.slice(
            hexadecimal ? 2 : 1
          ),

          hexadecimal ? 16 : 10
        );

        if (
          !Number.isSafeInteger(codigo) ||
          codigo <= 0 ||
          codigo > 0x10ffff ||
          (
            codigo >= 0xd800 &&
            codigo <= 0xdfff
          )
        ) {
          return "";
        }

        return String.fromCodePoint(
          codigo
        );
      }

      if (
        Object.prototype.hasOwnProperty.call(
          ENTIDADES_HTML,
          entidade
        )
      ) {
        return ENTIDADES_HTML[entidade];
      }

      return correspondencia;
    }
  );
}

/* =========================================================
   REMOVER CARACTERES INVISÍVEIS

   Preserva tabulações e quebras de linha para
   normalização posterior.
========================================================= */

function removerCaracteresInvisiveis(
  valor: string
): string {
  return Array.from(valor)
    .filter((caractere) => {
      const codigo =
        caractere.codePointAt(0) ?? 0;

      if (
        codigo === 9 ||
        codigo === 10 ||
        codigo === 13
      ) {
        return true;
      }

      if (
        codigo <= 31 ||
        (
          codigo >= 127 &&
          codigo <= 159
        )
      ) {
        return false;
      }

      if (
        codigo === 0x00ad ||
        codigo === 0xfeff ||
        codigo === 0x200b ||
        codigo === 0x200c ||
        codigo === 0x200d ||
        codigo === 0x200e ||
        codigo === 0x200f ||
        (
          codigo >= 0x202a &&
          codigo <= 0x202e
        ) ||
        (
          codigo >= 0x2060 &&
          codigo <= 0x206f
        )
      ) {
        return false;
      }

      return true;
    })
    .join("");
}

/* =========================================================
   NORMALIZAR TEXTO SIMPLES

   Recebe texto já extraído pelo adaptador.

   Não utilizar esta função como sanitizador
   de HTML para renderização no navegador.
========================================================= */

export function normalizarTexto(
  valor: unknown,

  limite = 1000,

  preservarQuebrasLinha = false
): string | null {
  if (
    typeof valor !== "string" ||
    !limiteTextoValido(limite) ||
    valor.length >
      CONFIGURACAO_NORMALIZADOR
        .tamanhoMaximoTextoEntrada
  ) {
    return null;
  }

  let texto = decodificarEntidadesHtml(
    valor
  );

  texto = removerCaracteresInvisiveis(
    texto
  );

  texto = texto
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ");

  if (preservarQuebrasLinha) {
    texto = texto
      .split("\n")
      .map((linha) =>
        linha
          .replace(/[^\S\n]+/g, " ")
          .trim()
      )
      .join("\n")
      .replace(/\n{3,}/g, "\n\n");
  } else {
    texto = texto.replace(/\s+/gu, " ");
  }

  texto = texto.trim();

  if (texto.length === 0) {
    return null;
  }

  /*
   * Não truncar silenciosamente informações.
   * O adaptador deverá registrar um aviso
   * quando o campo exceder o limite.
   */

  if (texto.length > limite) {
    return null;
  }

  return texto;
}

/* =========================================================
   NORMALIZAR NOME
========================================================= */

export function normalizarNomeProduto(
  valor: unknown
): string | null {
  return normalizarTexto(
    valor,

    CONFIGURACAO_NORMALIZADOR
      .tamanhoMaximoNome
  );
}

/* =========================================================
   NORMALIZAR MARCA
========================================================= */

export function normalizarMarca(
  valor: unknown
): string | null {
  return normalizarTexto(
    valor,

    CONFIGURACAO_NORMALIZADOR
      .tamanhoMaximoMarca
  );
}

/* =========================================================
   NORMALIZAR DESCRIÇÃO CURTA
========================================================= */

export function normalizarDescricaoCurta(
  valor: unknown
): string | null {
  return normalizarTexto(
    valor,

    CONFIGURACAO_NORMALIZADOR
      .tamanhoMaximoDescricaoCurta
  );
}

/* =========================================================
   NORMALIZAR DESCRIÇÃO COMPLETA

   Preserva parágrafos e quebras de linha.
========================================================= */

export function normalizarDescricao(
  valor: unknown
): string | null {
  return normalizarTexto(
    valor,

    CONFIGURACAO_NORMALIZADOR
      .tamanhoMaximoDescricao,

    true
  );
}

/* =========================================================
   NORMALIZAR SKU DO FORNECEDOR

   Não altera maiúsculas e minúsculas.
   Não gera automaticamente SKU interno.
   Não remove zeros à esquerda.
========================================================= */

export function normalizarSku(
  valor: unknown
): string | null {
  if (typeof valor !== "string") {
    return null;
  }

  const sku = valor.trim();

  if (
    sku.length === 0 ||
    sku.length >
      CONFIGURACAO_NORMALIZADOR
        .tamanhoMaximoSku
  ) {
    return null;
  }

  if (
    !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/
      .test(sku)
  ) {
    return null;
  }

  return sku;
}

/* =========================================================
   NORMALIZAR REFERÊNCIA DO FORNECEDOR
========================================================= */

export function normalizarReferencia(
  valor: unknown
): string | null {
  return normalizarTexto(
    valor,

    CONFIGURACAO_NORMALIZADOR
      .tamanhoMaximoReferencia
  );
}

/* =========================================================
   GERAR SLUG SUGERIDO

   A unicidade deverá ser garantida pelo
   serviço de persistência.
========================================================= */

export function gerarSlugProduto(
  valor: unknown
): string | null {
  const nome =
    normalizarNomeProduto(valor);

  if (!nome) {
    return null;
  }

  const slug = nome
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(
      0,

      CONFIGURACAO_NORMALIZADOR
        .tamanhoMaximoSlug
    )
    .replace(/-+$/g, "");

  return slug.length > 0
    ? slug
    : null;
}

/* =========================================================
   NORMALIZAR NÚMERO DECIMAL

   O formato deve ser informado pelo adaptador
   quando a origem utilizar texto.

   Não tenta adivinhar separadores decimais.
========================================================= */

export function normalizarNumero(
  valor: unknown,

  opcoes: OpcoesNormalizacaoNumero = {}
): number | null {
  let numero: number;

  if (typeof valor === "number") {
    numero = valor;
  } else if (typeof valor === "string") {
    if (
      valor.length === 0 ||
      valor.length > 100
    ) {
      return null;
    }

    const texto = valor.trim();

    const formato =
      opcoes.formato ?? "pt-BR";

    if (formato === "pt-BR") {
      const formatoValido =
        /^-?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/
          .test(texto);

      if (!formatoValido) {
        return null;
      }

      numero = Number(
        texto
          .replace(/\./g, "")
          .replace(",", ".")
      );
    } else if (formato === "en-US") {
      const formatoValido =
        /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/
          .test(texto);

      if (!formatoValido) {
        return null;
      }

      numero = Number(
        texto.replace(/,/g, "")
      );
    } else {
      return null;
    }
  } else {
    return null;
  }

  if (
    !Number.isFinite(numero) ||
    Math.abs(numero) >
      Number.MAX_SAFE_INTEGER
  ) {
    return null;
  }

  if (
    numero < 0 &&
    opcoes.permitirNegativo !== true
  ) {
    return null;
  }

  return Object.is(numero, -0)
    ? 0
    : numero;
}

/* =========================================================
   NORMALIZAR PREÇO EM CENTAVOS

   A entrada representa reais, não centavos.

   Exemplos:
   49.90        -> 4990
   "R$ 49,90"   -> 4990
   "1.299,90"   -> 129990

   Não realiza conversão de moedas.
   Não arredonda preços com mais de duas
   casas decimais.
========================================================= */

export function normalizarPrecoCentavos(
  valor: unknown,

  formato: FormatoNumero = "pt-BR"
): number | null {
  let entrada = valor;

  if (typeof entrada === "string") {
    entrada = entrada
      .trim()
      .replace(/^R\$\s*/i, "")
      .replace(/^BRL\s*/i, "")
      .trim();
  }

  const numero = normalizarNumero(
    entrada,
    { formato }
  );

  if (numero === null) {
    return null;
  }

  const centavosCalculados =
    numero * 100;

  const centavos =
    Math.round(centavosCalculados);

  if (
    Math.abs(
      centavosCalculados - centavos
    ) > 0.000001
  ) {
    return null;
  }

  if (
    !Number.isSafeInteger(centavos) ||
    centavos < 0 ||
    centavos >
      CONFIGURACAO_NORMALIZADOR
        .precoMaximoCentavos
  ) {
    return null;
  }

  return centavos;
}

/* =========================================================
   VALIDAR PREÇO JÁ EXPRESSO EM CENTAVOS

   Utilizar quando a API do fornecedor
   retornar valores monetários inteiros.
========================================================= */

export function validarPrecoCentavos(
  valor: unknown
): number | null {
  if (
    typeof valor !== "number" ||
    !Number.isSafeInteger(valor) ||
    valor < 0 ||
    valor >
      CONFIGURACAO_NORMALIZADOR
        .precoMaximoCentavos
  ) {
    return null;
  }

  return valor;
}

/* =========================================================
   NORMALIZAR PERCENTUAL

   Retorna valor entre 0 e 100.
========================================================= */

export function normalizarPercentual(
  valor: unknown,

  formato: FormatoNumero = "pt-BR"
): number | null {
  const entrada =
    typeof valor === "string"
      ? valor
          .trim()
          .replace(/%$/, "")
          .trim()
      : valor;

  const numero = normalizarNumero(
    entrada,
    { formato }
  );

  if (
    numero === null ||
    numero > 100
  ) {
    return null;
  }

  return numero;
}

/* =========================================================
   NORMALIZAR ESTOQUE DO FORNECEDOR

   Estoque desconhecido permanece null.

   Não transforma disponibilidade booleana
   em quantidade de estoque.
========================================================= */

export function normalizarEstoque(
  valor: unknown
): number | null {
  if (
    typeof valor === "string" &&
    !/^\d+$/.test(valor.trim())
  ) {
    return null;
  }

  const quantidade =
    normalizarNumero(valor);

  if (
    quantidade === null ||
    !Number.isSafeInteger(quantidade) ||
    quantidade >
      CONFIGURACAO_NORMALIZADOR
        .estoqueMaximo
  ) {
    return null;
  }

  return quantidade;
}

/* =========================================================
   NORMALIZAR PESO PARA GRAMAS

   Preserva a unidade explicitamente informada.

   Exemplos:
   1,5 kg -> 1500 g
   250 g  -> 250 g
   600 mg -> 0,6 g
========================================================= */

export function normalizarPesoGramas(
  valor: unknown,

  unidade?: UnidadePeso,

  formato: FormatoNumero = "pt-BR"
): number | null {
  let entrada = valor;

  let unidadeFinal = unidade;

  if (typeof valor === "string") {
    if (valor.length > 100) {
      return null;
    }

    const correspondencia =
      /^([\d.,]+)\s*(mg|kg|g)$/i
        .exec(valor.trim());

    if (correspondencia) {
      entrada = correspondencia[1];

      const unidadeDetectada =
        correspondencia[2]
          .toLowerCase() as UnidadePeso;

      if (
        unidadeFinal &&
        unidadeFinal !== unidadeDetectada
      ) {
        return null;
      }

      unidadeFinal = unidadeDetectada;
    }
  }

  if (
    unidadeFinal !== "mg" &&
    unidadeFinal !== "g" &&
    unidadeFinal !== "kg"
  ) {
    return null;
  }

  const numero = normalizarNumero(
    entrada,
    { formato }
  );

  if (
    numero === null ||
    numero <= 0
  ) {
    return null;
  }

  const fatores: Record<
    UnidadePeso,
    number
  > = {
    mg: 0.001,

    g: 1,

    kg: 1000,
  };

  const peso =
    numero * fatores[unidadeFinal];

  if (
    !Number.isFinite(peso) ||
    peso >
      CONFIGURACAO_NORMALIZADOR
        .pesoMaximoGramas
  ) {
    return null;
  }

  const normalizado =
    Math.round(peso * 1000) / 1000;

  return normalizado > 0
    ? normalizado
    : null;
}

/* =========================================================
   NORMALIZAR DIMENSÕES PARA MILÍMETROS
========================================================= */

export function normalizarDimensaoMilimetros(
  valor: unknown,

  unidade?: UnidadeDimensao,

  formato: FormatoNumero = "pt-BR"
): number | null {
  let entrada = valor;

  let unidadeFinal = unidade;

  if (typeof valor === "string") {
    if (valor.length > 100) {
      return null;
    }

    const correspondencia =
      /^([\d.,]+)\s*(mm|cm|m)$/i
        .exec(valor.trim());

    if (correspondencia) {
      entrada = correspondencia[1];

      const unidadeDetectada =
        correspondencia[2]
          .toLowerCase() as UnidadeDimensao;

      if (
        unidadeFinal &&
        unidadeFinal !== unidadeDetectada
      ) {
        return null;
      }

      unidadeFinal = unidadeDetectada;
    }
  }

  if (
    unidadeFinal !== "mm" &&
    unidadeFinal !== "cm" &&
    unidadeFinal !== "m"
  ) {
    return null;
  }

  const numero = normalizarNumero(
    entrada,
    { formato }
  );

  if (
    numero === null ||
    numero <= 0
  ) {
    return null;
  }

  const fatores: Record<
    UnidadeDimensao,
    number
  > = {
    mm: 1,

    cm: 10,

    m: 1000,
  };

  const dimensao =
    numero * fatores[unidadeFinal];

  if (
    !Number.isFinite(dimensao) ||
    dimensao >
      CONFIGURACAO_NORMALIZADOR
        .dimensaoMaximaMilimetros
  ) {
    return null;
  }

  const normalizado =
    Math.round(dimensao * 1000) / 1000;

  return normalizado > 0
    ? normalizado
    : null;
}

/* =========================================================
   NORMALIZAR CONJUNTO DE DIMENSÕES

   As unidades devem ser conhecidas pelo
   adaptador ou estar presentes nos valores.
========================================================= */

export function normalizarDimensoes(
  valores: unknown,

  unidadePeso?: UnidadePeso,

  unidadeDimensao?: UnidadeDimensao,

  formato: FormatoNumero = "pt-BR"
): DimensoesNormalizadas {
  const dados = objetoValido(valores)
    ? valores
    : {};

  return {
    pesoGramas:
      normalizarPesoGramas(
        dados.peso,

        unidadePeso,

        formato
      ),

    alturaMilimetros:
      normalizarDimensaoMilimetros(
        dados.altura,

        unidadeDimensao,

        formato
      ),

    larguraMilimetros:
      normalizarDimensaoMilimetros(
        dados.largura,

        unidadeDimensao,

        formato
      ),

    comprimentoMilimetros:
      normalizarDimensaoMilimetros(
        dados.comprimento,

        unidadeDimensao,

        formato
      ),
  };
}

/* =========================================================
   VALIDAR DÍGITO VERIFICADOR GTIN

   Formatos suportados:
   - GTIN-8;
   - GTIN-12 (UPC-A);
   - GTIN-13 (EAN-13);
   - GTIN-14.
========================================================= */

export function gtinValido(
  valor: unknown
): valor is string {
  if (
    typeof valor !== "string" ||
    !/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/
      .test(valor)
  ) {
    return false;
  }

  if (/^0+$/.test(valor)) {
    return false;
  }

  const digitos =
    valor.split("").map(Number);

  const digitoInformado =
    digitos.pop();

  let soma = 0;

  let multiplicador = 3;

  for (
    let indice = digitos.length - 1;
    indice >= 0;
    indice--
  ) {
    soma +=
      digitos[indice] * multiplicador;

    multiplicador =
      multiplicador === 3 ? 1 : 3;
  }

  const digitoCalculado =
    (10 - (soma % 10)) % 10;

  return (
    digitoInformado === digitoCalculado
  );
}

/* =========================================================
   NORMALIZAR GTIN

   Exige texto para preservar zeros à esquerda.
   Não inventa códigos de barras.
========================================================= */

export function normalizarGtin(
  valor: unknown
): string | null {
  if (
    typeof valor !== "string" ||
    valor.length > 50
  ) {
    return null;
  }

  const codigo = valor
    .trim()
    .replace(/[\s-]/g, "");

  return gtinValido(codigo)
    ? codigo
    : null;
}

/* =========================================================
   NORMALIZAR CHAVE DE COMPARAÇÃO

   Utilizada apenas para comparações.

   Não substitui o texto original do produto.
========================================================= */

function normalizarChaveComparacao(
  valor: string
): string {
  return valor
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[\s_-]+/g, " ")
    .trim();
}

/* =========================================================
   NORMALIZAR DISPONIBILIDADE

   Aceita valores comuns de APIs, Schema.org
   e informações textuais de fornecedores.
========================================================= */

export function normalizarDisponibilidade(
  valor: unknown
): DisponibilidadeNormalizada {
  if (valor === true) {
    return "disponivel";
  }

  if (valor === false) {
    return "indisponivel";
  }

  const texto = normalizarTexto(
    valor,
    200
  );

  if (!texto) {
    return "desconhecida";
  }

  const semPrefixo = texto.replace(
    /^https?:\/\/schema\.org\//i,
    ""
  );

  const chave =
    normalizarChaveComparacao(
      semPrefixo
    );

  const disponiveis = new Set([
    "instock",

    "in stock",

    "available",

    "disponivel",

    "em estoque",

    "pronta entrega",

    "limitedavailability",

    "limited availability",
  ]);

  const indisponiveis = new Set([
    "outofstock",

    "out of stock",

    "soldout",

    "sold out",

    "indisponivel",

    "sem estoque",

    "esgotado",

    "discontinued",

    "descontinuado",
  ]);

  const sobEncomenda = new Set([
    "backorder",

    "back order",

    "sob encomenda",

    "por encomenda",
  ]);

  const preVenda = new Set([
    "preorder",

    "pre order",

    "presale",

    "pre sale",

    "pre venda",
  ]);

  if (disponiveis.has(chave)) {
    return "disponivel";
  }

  if (indisponiveis.has(chave)) {
    return "indisponivel";
  }

  if (sobEncomenda.has(chave)) {
    return "sob_encomenda";
  }

  if (preVenda.has(chave)) {
    return "pre_venda";
  }

  return "desconhecida";
}

/* =========================================================
   NORMALIZAR VALOR BOOLEANO

   Não utiliza Boolean(valor), pois strings
   como "false" seriam convertidas em true.
========================================================= */

export function normalizarBooleano(
  valor: unknown
): boolean | null {
  if (typeof valor === "boolean") {
    return valor;
  }

  if (valor === 1) {
    return true;
  }

  if (valor === 0) {
    return false;
  }

  if (typeof valor !== "string") {
    return null;
  }

  const chave =
    normalizarChaveComparacao(valor);

  if (
    [
      "true",
      "sim",
      "yes",
      "1",
    ].includes(chave)
  ) {
    return true;
  }

  if (
    [
      "false",
      "nao",
      "no",
      "0",
    ].includes(chave)
  ) {
    return false;
  }

  return null;
}

/* =========================================================
   NORMALIZAR LISTA DE TEXTOS

   Remove valores vazios e duplicados.
   Preserva a ordem original.
========================================================= */

export function normalizarListaTextos(
  valores: unknown,

  maximoItens: number =
    CONFIGURACAO_NORMALIZADOR
      .maximoItensLista,

  tamanhoMaximoItem = 1000
): string[] {
  if (
    !Array.isArray(valores) ||
    !Number.isSafeInteger(maximoItens) ||
    maximoItens <= 0 ||
    !limiteTextoValido(tamanhoMaximoItem)
  ) {
    return [];
  }

  const limite = Math.min(
    maximoItens,

    CONFIGURACAO_NORMALIZADOR
      .maximoItensLista
  );

  const resultado: string[] = [];

  const identificados =
    new Set<string>();

  for (const valor of valores.slice(
    0,
    limite * 5
  )) {
    const texto = normalizarTexto(
      valor,

      tamanhoMaximoItem
    );

    if (!texto) {
      continue;
    }

    const chave =
      normalizarChaveComparacao(texto);

    if (identificados.has(chave)) {
      continue;
    }

    identificados.add(chave);

    resultado.push(texto);

    if (resultado.length >= limite) {
      break;
    }
  }

  return resultado;
}

/* =========================================================
   NORMALIZAR ATRIBUTOS TÉCNICOS

   Aceita:
   [
     { nome: "Material", valor: "Silicone" }
   ]

   Ou:
   {
     Material: "Silicone"
   }

   Valores conflitantes são preservados para
   análise posterior pelo serviço de importação.
========================================================= */

export function normalizarAtributos(
  valores: unknown
): AtributoNormalizado[] {
  let entradas: unknown[];

  if (Array.isArray(valores)) {
    entradas = valores;
  } else if (objetoValido(valores)) {
    entradas = Object.entries(valores)
      .map(([nome, valor]) => ({
        nome,

        valor,
      }));
  } else {
    return [];
  }

  const resultado:
    AtributoNormalizado[] = [];

  const identificados =
    new Set<string>();

  const limite =
    CONFIGURACAO_NORMALIZADOR
      .maximoAtributos;

  for (const entrada of entradas.slice(
    0,
    limite * 5
  )) {
    if (!objetoValido(entrada)) {
      continue;
    }

    const nome = normalizarTexto(
      entrada.nome,
      120
    );

    let valorBruto = entrada.valor;

    if (
      typeof valorBruto === "number" &&
      Number.isFinite(valorBruto)
    ) {
      valorBruto = String(valorBruto);
    }

    if (typeof valorBruto === "boolean") {
      valorBruto =
        valorBruto ? "Sim" : "Não";
    }

    const valor = normalizarTexto(
      valorBruto,

      CONFIGURACAO_NORMALIZADOR
        .tamanhoMaximoAtributo
    );

    if (!nome || !valor) {
      continue;
    }

    const chave = JSON.stringify([
      normalizarChaveComparacao(nome),

      normalizarChaveComparacao(valor),
    ]);

    if (identificados.has(chave)) {
      continue;
    }

    identificados.add(chave);

    resultado.push({
      nome,

      valor,
    });

    if (resultado.length >= limite) {
      break;
    }
  }

  return resultado;
}

/* =========================================================
   NORMALIZAR URL DE REFERÊNCIA

   Realiza apenas validação estrutural.

   Antes de realizar qualquer download,
   utilizar o cliente HTTP seguro e a política
   de domínios autorizados.

   Uma URL normalizada não representa
   autorização para estabelecer conexão.
========================================================= */

export function normalizarUrlReferencia(
  valor: unknown,

  urlBase?: string
): string | null {
  if (
    typeof valor !== "string" ||
    valor.length === 0 ||
    valor.length >
      CONFIGURACAO_NORMALIZADOR
        .tamanhoMaximoUrl
  ) {
    return null;
  }

  const entrada = valor.trim();

  if (
    entrada.length === 0 ||
    /\s/u.test(entrada) ||
    entrada.includes("\\")
  ) {
    return null;
  }

  const possuiControle =
    Array.from(entrada).some(
      (caractere) => {
        const codigo =
          caractere.charCodeAt(0);

        return (
          codigo <= 31 ||
          (
            codigo >= 127 &&
            codigo <= 159
          )
        );
      }
    );

  if (possuiControle) {
    return null;
  }

  try {
    const endereco = urlBase
      ? new URL(entrada, urlBase)
      : new URL(entrada);

    if (
      endereco.protocol !== "https:" ||
      endereco.username !== "" ||
      endereco.password !== "" ||
      endereco.port !== ""
    ) {
      return null;
    }

    endereco.hash = "";

    if (
      endereco.href.length >
        CONFIGURACAO_NORMALIZADOR
          .tamanhoMaximoUrl
    ) {
      return null;
    }

    return endereco.href;
  } catch {
    return null;
  }
}

/* =========================================================
   NORMALIZAR IMAGENS

   Apenas organiza referências externas.

   Não realiza downloads.
   Não publica imagens.
   Não garante direitos de utilização.
   Não verifica o conteúdo binário.
========================================================= */

export function normalizarImagens(
  valores: unknown,

  urlBase?: string
): ImagemNormalizada[] {
  if (!Array.isArray(valores)) {
    return [];
  }

  const resultado:
    ImagemNormalizada[] = [];

  const identificados =
    new Set<string>();

  const limite =
    CONFIGURACAO_NORMALIZADOR
      .maximoImagens;

  for (const entrada of valores.slice(
    0,
    limite * 5
  )) {
    let urlBruta: unknown;

    let altBruto: unknown = null;

    if (typeof entrada === "string") {
      urlBruta = entrada;
    } else if (objetoValido(entrada)) {
      urlBruta = entrada.url;

      altBruto = entrada.alt;
    } else {
      continue;
    }

    const url = normalizarUrlReferencia(
      urlBruta,

      urlBase
    );

    if (
      !url ||
      identificados.has(url)
    ) {
      continue;
    }

    identificados.add(url);

    resultado.push({
      url,

      alt: normalizarTexto(
        altBruto,
        250
      ),

      ordem: resultado.length,
    });

    if (resultado.length >= limite) {
      break;
    }
  }

  return resultado;
}
