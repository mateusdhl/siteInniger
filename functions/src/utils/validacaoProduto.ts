
import {
  TIPOS_PRODUTO,
  ORIGENS_PRODUTO,
  MODALIDADES_ESTOQUE,
} from "../types/produto";

import type {
  NovoProduto,
  Produto,
  VariacaoProduto,
  PrecificacaoProduto,
} from "../types/produto";

import {
  gtinValido,
} from "../importadores/normalizadorProduto";

/* =========================================================
   CONFIGURAÇÕES DE VALIDAÇÃO
========================================================= */

export const LIMITES_VALIDACAO_PRODUTO =
  Object.freeze({
    nome: 250,

    slug: 180,

    sku: 100,

    marca: 120,

    descricaoCurta: 1000,

    descricaoCompleta: 30000,

    textoTecnico: 10000,

    atributo: 1000,

    identificador: 128,

    maximoImagens: 20,

    maximoTags: 30,

    maximoAtributos: 100,

    maximoItensLista: 100,

    maximoOpcoesVariacao: 5,

    maximoValoresPorOpcao: 50,

    maximoVariacoes: 100,

    maximoPrecoCentavos: 100000000,

    maximoEstoque: 10000000,

    maximoPesoGramas: 1000000,

    maximoDimensaoMilimetros: 100000,

    maximoPontosBase: 10000,

    maximoErros: 100,
  });

/* =========================================================
   TIPOS DE VALIDAÇÃO
========================================================= */

export type CodigoErroValidacaoProduto =
  | "CAMPO_OBRIGATORIO"
  | "CAMPO_NAO_PERMITIDO"
  | "TIPO_INVALIDO"
  | "FORMATO_INVALIDO"
  | "VALOR_INVALIDO"
  | "LIMITE_EXCEDIDO"
  | "VALOR_DUPLICADO"
  | "PRECO_INVALIDO"
  | "ESTOQUE_INVALIDO"
  | "GTIN_INVALIDO"
  | "DIMENSAO_INVALIDA"
  | "MIDIA_INVALIDA"
  | "VARIACAO_INVALIDA"
  | "ORIGEM_INVALIDA"
  | "PUBLICACAO_NAO_PERMITIDA"
  | "REVISAO_PENDENTE";

export interface ErroValidacaoProduto {
  readonly campo: string;

  readonly codigo:
    CodigoErroValidacaoProduto;

  readonly mensagem: string;
}

export type ResultadoValidacaoProduto<T> =
  | {
      readonly sucesso: true;

      readonly dados: T;
    }
  | {
      readonly sucesso: false;

      readonly erros:
        readonly ErroValidacaoProduto[];
    };

type ObjetoDados =
  Record<string, unknown>;

/* =========================================================
   VALIDADOR CENTRAL
========================================================= */

class ValidadorProduto {
  private readonly erros:
    ErroValidacaoProduto[] = [];

  adicionarErro(
    campo: string,

    codigo: CodigoErroValidacaoProduto,

    mensagem: string
  ): void {
    if (
      this.erros.length >=
      LIMITES_VALIDACAO_PRODUTO.maximoErros
    ) {
      return;
    }

    this.erros.push({
      campo,

      codigo,

      mensagem,
    });
  }

  obterErros(): ErroValidacaoProduto[] {
    return [...this.erros];
  }

  valido(): boolean {
    return this.erros.length === 0;
  }

  /* =======================================================
     VALIDAR OBJETO E CAMPOS PERMITIDOS
  ======================================================= */

  objeto(
    valor: unknown,

    campo: string,

    camposPermitidos: readonly string[]
  ): ObjetoDados | null {
    if (
      typeof valor !== "object" ||
      valor === null ||
      Array.isArray(valor)
    ) {
      this.adicionarErro(
        campo,
        "TIPO_INVALIDO",
        "O campo deve ser um objeto."
      );

      return null;
    }

    const prototipo =
      Object.getPrototypeOf(valor);

    if (
      prototipo !== Object.prototype &&
      prototipo !== null
    ) {
      this.adicionarErro(
        campo,
        "TIPO_INVALIDO",
        "Estrutura de objeto inválida."
      );

      return null;
    }

    const dados =
      valor as ObjetoDados;

    const permitidos =
      new Set(camposPermitidos);

    for (const chave of Object.keys(dados)) {
      if (!permitidos.has(chave)) {
        this.adicionarErro(
          campo,
          "CAMPO_NAO_PERMITIDO",
          "O objeto contém campos não permitidos."
        );

        break;
      }
    }

    for (const chave of camposPermitidos) {
      if (
        !Object.prototype.hasOwnProperty.call(
          dados,
          chave
        )
      ) {
        this.adicionarErro(
          `${campo}.${chave}`,
          "CAMPO_OBRIGATORIO",
          "O campo deve ser informado."
        );
      }
    }

    return dados;
  }

  /* =======================================================
     VALIDAR TEXTO
  ======================================================= */

  texto(
    valor: unknown,

    campo: string,

    maximo: number,

    opcoes: {
      nullable?: boolean;

      permitirVazio?: boolean;

      multiline?: boolean;
    } = {}
  ): boolean {
    if (
      valor === null &&
      opcoes.nullable === true
    ) {
      return true;
    }

    if (typeof valor !== "string") {
      this.adicionarErro(
        campo,
        "TIPO_INVALIDO",
        "O campo deve ser um texto."
      );

      return false;
    }

    if (valor.length > maximo) {
      this.adicionarErro(
        campo,
        "LIMITE_EXCEDIDO",
        `O campo permite até ${maximo} caracteres.`
      );

      return false;
    }

    if (
      opcoes.permitirVazio !== true &&
      valor.trim().length === 0
    ) {
      this.adicionarErro(
        campo,
        "CAMPO_OBRIGATORIO",
        "O campo não pode estar vazio."
      );

      return false;
    }

    if (valor !== valor.trim()) {
      this.adicionarErro(
        campo,
        "FORMATO_INVALIDO",
        "Remova espaços no início e no final."
      );

      return false;
    }

    const possuiControle =
      Array.from(valor).some(
        (caractere) => {
          const codigo =
            caractere.codePointAt(0) ?? 0;

          if (
            opcoes.multiline === true &&
            (codigo === 9 || codigo === 10)
          ) {
            return false;
          }

          return (
            codigo <= 31 ||
            (codigo >= 127 && codigo <= 159) ||
            (codigo >= 0x202a && codigo <= 0x202e) ||
            (codigo >= 0x2066 && codigo <= 0x2069) ||
            codigo === 0xfeff
          );
        }
      );

    if (possuiControle) {
      this.adicionarErro(
        campo,
        "FORMATO_INVALIDO",
        "O texto contém caracteres não permitidos."
      );

      return false;
    }

    return true;
  }

  /* =======================================================
     VALIDAR IDENTIFICADOR INTERNO
  ======================================================= */

  identificador(
    valor: unknown,

    campo: string,

    nullable = false
  ): boolean {
    if (valor === null && nullable) {
      return true;
    }

    if (
      !this.texto(
        valor,
        campo,
        LIMITES_VALIDACAO_PRODUTO.identificador
      )
    ) {
      return false;
    }

    if (
      typeof valor !== "string" ||
      !/^[a-zA-Z0-9_-]+$/.test(valor) ||
      /^__.*__$/.test(valor)
    ) {
      this.adicionarErro(
        campo,
        "FORMATO_INVALIDO",
        "Identificador inválido."
      );

      return false;
    }

    return true;
  }

  /* =======================================================
     VALIDAR BOOLEANO
  ======================================================= */

  booleano(
    valor: unknown,

    campo: string
  ): boolean {
    if (typeof valor !== "boolean") {
      this.adicionarErro(
        campo,
        "TIPO_INVALIDO",
        "O campo deve ser verdadeiro ou falso."
      );

      return false;
    }

    return true;
  }

  /* =======================================================
     VALIDAR ENUMERAÇÃO
  ======================================================= */

  enumeracao(
    valor: unknown,

    campo: string,

    permitidos: readonly string[]
  ): boolean {
    if (
      typeof valor !== "string" ||
      !permitidos.includes(valor)
    ) {
      this.adicionarErro(
        campo,
        "VALOR_INVALIDO",
        "O valor informado não é permitido."
      );

      return false;
    }

    return true;
  }

  /* =======================================================
     VALIDAR NÚMERO
  ======================================================= */

  numero(
    valor: unknown,

    campo: string,

    minimo: number,

    maximo: number,

    opcoes: {
      nullable?: boolean;

      inteiro?: boolean;
    } = {}
  ): boolean {
    if (
      valor === null &&
      opcoes.nullable === true
    ) {
      return true;
    }

    if (
      typeof valor !== "number" ||
      !Number.isFinite(valor)
    ) {
      this.adicionarErro(
        campo,
        "TIPO_INVALIDO",
        "O campo deve ser um número válido."
      );

      return false;
    }

    if (
      opcoes.inteiro === true &&
      !Number.isSafeInteger(valor)
    ) {
      this.adicionarErro(
        campo,
        "FORMATO_INVALIDO",
        "O campo deve ser um número inteiro."
      );

      return false;
    }

    if (
      valor < minimo ||
      valor > maximo
    ) {
      this.adicionarErro(
        campo,
        "VALOR_INVALIDO",
        `O valor deve estar entre ${minimo} e ${maximo}.`
      );

      return false;
    }

    return true;
  }

  /* =======================================================
     VALIDAR ARRAY
  ======================================================= */

  lista(
    valor: unknown,

    campo: string,

    maximo: number
  ): unknown[] | null {
    if (!Array.isArray(valor)) {
      this.adicionarErro(
        campo,
        "TIPO_INVALIDO",
        "O campo deve ser uma lista."
      );

      return null;
    }

    if (valor.length > maximo) {
      this.adicionarErro(
        campo,
        "LIMITE_EXCEDIDO",
        `A lista permite até ${maximo} itens.`
      );

      return null;
    }

    return valor;
  }

  /* =======================================================
     VALIDAR LISTA DE TEXTOS
  ======================================================= */

  listaTextos(
    valor: unknown,

    campo: string,

    maximoItens: number,

    maximoTexto: number
  ): void {
    const lista = this.lista(
      valor,
      campo,
      maximoItens
    );

    if (!lista) {
      return;
    }

    const identificados =
      new Set<string>();

    lista.forEach((item, indice) => {
      const caminho =
        `${campo}[${indice}]`;

      if (
        !this.texto(
          item,
          caminho,
          maximoTexto
        ) ||
        typeof item !== "string"
      ) {
        return;
      }

      const chave = item
        .normalize("NFC")
        .toLowerCase()
        .replace(/\s+/gu, " ");

      if (identificados.has(chave)) {
        this.adicionarErro(
          caminho,
          "VALOR_DUPLICADO",
          "A lista contém valores duplicados."
        );
      }

      identificados.add(chave);
    });
  }

  /* =======================================================
     VALIDAR LISTA DE IDENTIFICADORES
  ======================================================= */

  listaIdentificadores(
    valor: unknown,

    campo: string,

    maximo: number
  ): void {
    const lista = this.lista(
      valor,
      campo,
      maximo
    );

    if (!lista) {
      return;
    }

    const identificados =
      new Set<string>();

    lista.forEach((item, indice) => {
      const caminho =
        `${campo}[${indice}]`;

      if (
        !this.identificador(
          item,
          caminho
        ) ||
        typeof item !== "string"
      ) {
        return;
      }

      if (identificados.has(item)) {
        this.adicionarErro(
          caminho,
          "VALOR_DUPLICADO",
          "Identificador duplicado."
        );
      }

      identificados.add(item);
    });
  }
}

/* =========================================================
   VALIDAR SKU INTERNO

   Não permite barras, espaços ou caracteres
   incompatíveis com a reserva interna de SKU.
========================================================= */

function validarSku(
  valor: unknown,

  campo: string,

  validador: ValidadorProduto
): void {
  if (
    !validador.texto(
      valor,
      campo,
      LIMITES_VALIDACAO_PRODUTO.sku
    )
  ) {
    return;
  }

  if (
    typeof valor !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/
      .test(valor)
  ) {
    validador.adicionarErro(
      campo,
      "FORMATO_INVALIDO",
      "O SKU interno possui caracteres inválidos."
    );
  }
}

/* =========================================================
   VALIDAR GTIN
========================================================= */

function validarGtin(
  valor: unknown,

  campo: string,

  validador: ValidadorProduto
): void {
  if (valor === null) {
    return;
  }

  if (!gtinValido(valor)) {
    validador.adicionarErro(
      campo,
      "GTIN_INVALIDO",
      "O código GTIN possui formato ou dígito verificador inválido."
    );
  }
}

/* =========================================================
   VALIDAR IDENTIFICAÇÃO
========================================================= */

function validarIdentificacao(
  valor: unknown,

  validador: ValidadorProduto
): void {
  const campo = "identificacao";

  const dados = validador.objeto(
    valor,
    campo,
    [
      "nome",
      "slug",
      "sku",
      "gtin",
      "marca",
      "fabricante",
      "modelo",
    ]
  );

  if (!dados) {
    return;
  }

  validador.texto(
    dados.nome,
    `${campo}.nome`,
    LIMITES_VALIDACAO_PRODUTO.nome
  );

  if (
    validador.texto(
      dados.slug,
      `${campo}.slug`,
      LIMITES_VALIDACAO_PRODUTO.slug
    ) &&
    typeof dados.slug === "string" &&
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/
      .test(dados.slug)
  ) {
    validador.adicionarErro(
      `${campo}.slug`,
      "FORMATO_INVALIDO",
      "O slug deve conter letras minúsculas, números e hífens."
    );
  }

  validarSku(
    dados.sku,
    `${campo}.sku`,
    validador
  );

  validarGtin(
    dados.gtin,
    `${campo}.gtin`,
    validador
  );

  for (const chave of [
    "marca",
    "fabricante",
    "modelo",
  ]) {
    validador.texto(
      dados[chave],
      `${campo}.${chave}`,
      LIMITES_VALIDACAO_PRODUTO.marca,
      { nullable: true }
    );
  }
}

/* =========================================================
   VALIDAR CLASSIFICAÇÃO
========================================================= */

function validarClassificacao(
  valor: unknown,

  validador: ValidadorProduto
): void {
  const campo = "classificacao";

  const dados = validador.objeto(
    valor,
    campo,
    [
      "departamentoId",
      "categoriaId",
      "subcategoriaId",
      "tags",
      "adulto",
    ]
  );

  if (!dados) {
    return;
  }

  for (const chave of [
    "departamentoId",
    "categoriaId",
    "subcategoriaId",
  ]) {
    validador.identificador(
      dados[chave],
      `${campo}.${chave}`,
      true
    );
  }

  if (
    dados.subcategoriaId !== null &&
    dados.categoriaId === null
  ) {
    validador.adicionarErro(
      `${campo}.categoriaId`,
      "CAMPO_OBRIGATORIO",
      "Informe a categoria antes da subcategoria."
    );
  }

  validador.listaTextos(
    dados.tags,
    `${campo}.tags`,
    LIMITES_VALIDACAO_PRODUTO.maximoTags,
    80
  );

  validador.booleano(
    dados.adulto,
    `${campo}.adulto`
  );
}

/* =========================================================
   VALIDAR DESCRIÇÃO
========================================================= */

function validarDescricao(
  valor: unknown,

  validador: ValidadorProduto
): void {
  const campo = "descricao";

  const dados = validador.objeto(
    valor,
    campo,
    [
      "curta",
      "completa",
      "beneficios",
      "caracteristicas",
      "modoDeUso",
      "composicao",
      "precaucoes",
    ]
  );

  if (!dados) {
    return;
  }

  validador.texto(
    dados.curta,
    `${campo}.curta`,
    LIMITES_VALIDACAO_PRODUTO.descricaoCurta,
    { permitirVazio: true }
  );

  validador.texto(
    dados.completa,
    `${campo}.completa`,
    LIMITES_VALIDACAO_PRODUTO.descricaoCompleta,
    {
      permitirVazio: true,
      multiline: true,
    }
  );

  for (const chave of [
    "modoDeUso",
    "composicao",
  ]) {
    validador.texto(
      dados[chave],
      `${campo}.${chave}`,
      LIMITES_VALIDACAO_PRODUTO.textoTecnico,
      {
        nullable: true,
        multiline: true,
      }
    );
  }

  for (const chave of [
    "beneficios",
    "caracteristicas",
    "precaucoes",
  ]) {
    validador.listaTextos(
      dados[chave],
      `${campo}.${chave}`,
      LIMITES_VALIDACAO_PRODUTO.maximoItensLista,
      1000
    );
  }
}

/* =========================================================
   VALIDAR FICHA TÉCNICA
========================================================= */

function validarFichaTecnica(
  valor: unknown,

  validador: ValidadorProduto
): void {
  const campo = "fichaTecnica";

  const dados = validador.objeto(
    valor,
    campo,
    [
      "conteudo",
      "embalagem",
      "material",
      "paisOrigem",
      "atributos",
    ]
  );

  if (!dados) {
    return;
  }

  for (const chave of [
    "conteudo",
    "embalagem",
    "material",
    "paisOrigem",
  ]) {
    validador.texto(
      dados[chave],
      `${campo}.${chave}`,
      1000,
      { nullable: true }
    );
  }

  const atributos = validador.lista(
    dados.atributos,
    `${campo}.atributos`,
    LIMITES_VALIDACAO_PRODUTO.maximoAtributos
  );

  if (!atributos) {
    return;
  }

  const chaves =
    new Set<string>();

  atributos.forEach((item, indice) => {
    const caminho =
      `${campo}.atributos[${indice}]`;

    const atributo = validador.objeto(
      item,
      caminho,
      [
        "chave",
        "nome",
        "valor",
        "unidade",
      ]
    );

    if (!atributo) {
      return;
    }

    if (
      validador.identificador(
        atributo.chave,
        `${caminho}.chave`
      ) &&
      typeof atributo.chave === "string"
    ) {
      const chave =
        atributo.chave.toLowerCase();

      if (chaves.has(chave)) {
        validador.adicionarErro(
          `${caminho}.chave`,
          "VALOR_DUPLICADO",
          "Atributo técnico duplicado."
        );
      }

      chaves.add(chave);
    }

    validador.texto(
      atributo.nome,
      `${caminho}.nome`,
      120
    );

    validador.texto(
      atributo.unidade,
      `${caminho}.unidade`,
      50,
      { nullable: true }
    );

    if (typeof atributo.valor === "string") {
      validador.texto(
        atributo.valor,
        `${caminho}.valor`,
        LIMITES_VALIDACAO_PRODUTO.atributo
      );
    } else if (
      typeof atributo.valor === "number"
    ) {
      validador.numero(
        atributo.valor,
        `${caminho}.valor`,
        -Number.MAX_SAFE_INTEGER,
        Number.MAX_SAFE_INTEGER
      );
    } else if (
      typeof atributo.valor !== "boolean"
    ) {
      validador.adicionarErro(
        `${caminho}.valor`,
        "TIPO_INVALIDO",
        "O atributo deve ser texto, número ou booleano."
      );
    }
  });
}

/* =========================================================
   VALIDAR DIMENSÕES
========================================================= */

function validarDimensoes(
  valor: unknown,

  campo: string,

  validador: ValidadorProduto
): void {
  const dados = validador.objeto(
    valor,
    campo,
    [
      "pesoGramas",
      "alturaMilimetros",
      "larguraMilimetros",
      "comprimentoMilimetros",
    ]
  );

  if (!dados) {
    return;
  }

  validador.numero(
    dados.pesoGramas,
    `${campo}.pesoGramas`,
    0.001,
    LIMITES_VALIDACAO_PRODUTO.maximoPesoGramas,
    { nullable: true }
  );

  for (const chave of [
    "alturaMilimetros",
    "larguraMilimetros",
    "comprimentoMilimetros",
  ]) {
    validador.numero(
      dados[chave],
      `${campo}.${chave}`,
      0.001,
      LIMITES_VALIDACAO_PRODUTO
        .maximoDimensaoMilimetros,
      { nullable: true }
    );
  }
}

/* =========================================================
   VALIDAR LOGÍSTICA
========================================================= */

function validarLogistica(
  valor: unknown,

  validador: ValidadorProduto
): void {
  const campo = "logistica";

  const dados = validador.objeto(
    valor,
    campo,
    [
      "produto",
      "embalagem",
      "exigeTransporteEspecial",
    ]
  );

  if (!dados) {
    return;
  }

  validarDimensoes(
    dados.produto,
    `${campo}.produto`,
    validador
  );

  validarDimensoes(
    dados.embalagem,
    `${campo}.embalagem`,
    validador
  );

  validador.booleano(
    dados.exigeTransporteEspecial,
    `${campo}.exigeTransporteEspecial`
  );
}

/* =========================================================
   VALIDAR PRECIFICAÇÃO
========================================================= */

function validarPrecificacaoInterna(
  valor: unknown,

  campo: string,

  validador: ValidadorProduto,

  exigirPrecoVenda = false
): void {
  const dados = validador.objeto(
    valor,
    campo,
    [
      "moeda",
      "custoAquisicaoCentavos",
      "precoVendaCentavos",
      "precoPromocionalCentavos",
      "custoEmbalagemCentavos",
      "custoFreteAbsorvidoCentavos",
      "taxaPagamentoPontosBase",
      "impostoEstimadoPontosBase",
    ]
  );

  if (!dados) {
    return;
  }

  validador.enumeracao(
    dados.moeda,
    `${campo}.moeda`,
    ["BRL"]
  );

  for (const chave of [
    "custoAquisicaoCentavos",
    "precoVendaCentavos",
    "precoPromocionalCentavos",
    "custoEmbalagemCentavos",
    "custoFreteAbsorvidoCentavos",
  ]) {
    const precoComercial =
      chave === "precoVendaCentavos" ||
      chave === "precoPromocionalCentavos";

    validador.numero(
      dados[chave],
      `${campo}.${chave}`,
      precoComercial ? 1 : 0,
      LIMITES_VALIDACAO_PRODUTO.maximoPrecoCentavos,
      {
        nullable: true,
        inteiro: true,
      }
    );
  }

  for (const chave of [
    "taxaPagamentoPontosBase",
    "impostoEstimadoPontosBase",
  ]) {
    validador.numero(
      dados[chave],
      `${campo}.${chave}`,
      0,
      LIMITES_VALIDACAO_PRODUTO.maximoPontosBase,
      {
        nullable: true,
        inteiro: true,
      }
    );
  }

  const venda =
    dados.precoVendaCentavos;

  const promocao =
    dados.precoPromocionalCentavos;

  if (
    exigirPrecoVenda &&
    (
      typeof venda !== "number" ||
      !Number.isSafeInteger(venda) ||
      venda <= 0
    )
  ) {
    validador.adicionarErro(
      `${campo}.precoVendaCentavos`,
      "PRECO_INVALIDO",
      "Informe um preço de venda válido."
    );
  }

  if (
    promocao !== null &&
    (
      typeof promocao !== "number" ||
      typeof venda !== "number" ||
      promocao >= venda
    )
  ) {
    validador.adicionarErro(
      `${campo}.precoPromocionalCentavos`,
      "PRECO_INVALIDO",
      "O preço promocional deve ser inferior ao preço de venda."
    );
  }
}

/* =========================================================
   VALIDAR ESTOQUE

   A quantidade reservada é controlada
   exclusivamente pelo backend.
========================================================= */

function validarEstoque(
  valor: unknown,

  campo: string,

  validador: ValidadorProduto,

  incluirReservas = false
): void {
  const campos = [
    "modalidade",
    "controlarEstoque",
    "quantidadeFisica",
    "quantidadeMinima",
    "permitirVendaSemEstoque",
  ];

  if (incluirReservas) {
    campos.push("quantidadeReservada");
  }

  const dados = validador.objeto(
    valor,
    campo,
    campos
  );

  if (!dados) {
    return;
  }

  validador.enumeracao(
    dados.modalidade,
    `${campo}.modalidade`,
    MODALIDADES_ESTOQUE
  );

  validador.booleano(
    dados.controlarEstoque,
    `${campo}.controlarEstoque`
  );

  validador.booleano(
    dados.permitirVendaSemEstoque,
    `${campo}.permitirVendaSemEstoque`
  );

  for (const chave of [
    "quantidadeFisica",
    "quantidadeMinima",
  ]) {
    validador.numero(
      dados[chave],
      `${campo}.${chave}`,
      0,
      LIMITES_VALIDACAO_PRODUTO.maximoEstoque,
      { inteiro: true }
    );
  }

  if (incluirReservas) {
    validador.numero(
      dados.quantidadeReservada,
      `${campo}.quantidadeReservada`,
      0,
      LIMITES_VALIDACAO_PRODUTO.maximoEstoque,
      { inteiro: true }
    );

    if (
      typeof dados.quantidadeReservada === "number" &&
      typeof dados.quantidadeFisica === "number" &&
      dados.quantidadeReservada >
        dados.quantidadeFisica
    ) {
      validador.adicionarErro(
        `${campo}.quantidadeReservada`,
        "ESTOQUE_INVALIDO",
        "As reservas não podem exceder o estoque físico."
      );
    }
  }

  if (
    dados.modalidade === "fornecedor" &&
    dados.quantidadeFisica !== 0
  ) {
    validador.adicionarErro(
      `${campo}.quantidadeFisica`,
      "ESTOQUE_INVALIDO",
      "O estoque do fornecedor não deve ser registrado como estoque próprio."
    );
  }

  if (
    dados.modalidade === "fornecedor" &&
    incluirReservas &&
    dados.quantidadeReservada !== 0
  ) {
    validador.adicionarErro(
      `${campo}.quantidadeReservada`,
      "ESTOQUE_INVALIDO",
      "Reservas de fornecedor devem ser controladas separadamente."
    );
  }
}

/* =========================================================
   VALIDAR OPÇÕES DE VARIAÇÃO
========================================================= */

function validarOpcoesVariacao(
  valor: unknown,

  tipo: unknown,

  validador: ValidadorProduto
): void {
  const campo = "opcoesVariacao";

  const opcoes = validador.lista(
    valor,
    campo,
    LIMITES_VALIDACAO_PRODUTO
      .maximoOpcoesVariacao
  );

  if (!opcoes) {
    return;
  }

  if (
    tipo === "simples" &&
    opcoes.length > 0
  ) {
    validador.adicionarErro(
      campo,
      "VARIACAO_INVALIDA",
      "Produtos simples não possuem opções de variação."
    );
  }

  const ids = new Set<string>();

  const nomes = new Set<string>();

  opcoes.forEach((item, indice) => {
    const caminho =
      `${campo}[${indice}]`;

    const opcao = validador.objeto(
      item,
      caminho,
      [
        "id",
        "nome",
        "valores",
      ]
    );

    if (!opcao) {
      return;
    }

    validador.identificador(
      opcao.id,
      `${caminho}.id`
    );

    validador.texto(
      opcao.nome,
      `${caminho}.nome`,
      120
    );

    validador.listaTextos(
      opcao.valores,
      `${caminho}.valores`,
      LIMITES_VALIDACAO_PRODUTO
        .maximoValoresPorOpcao,
      120
    );

    if (
      Array.isArray(opcao.valores) &&
      opcao.valores.length === 0
    ) {
      validador.adicionarErro(
        `${caminho}.valores`,
        "CAMPO_OBRIGATORIO",
        "Informe pelo menos um valor para a opção."
      );
    }

    if (typeof opcao.id === "string") {
      if (ids.has(opcao.id)) {
        validador.adicionarErro(
          `${caminho}.id`,
          "VALOR_DUPLICADO",
          "Identificador de opção duplicado."
        );
      }

      ids.add(opcao.id);
    }

    if (typeof opcao.nome === "string") {
      const nome =
        opcao.nome.normalize("NFC").toLowerCase();

      if (nomes.has(nome)) {
        validador.adicionarErro(
          `${caminho}.nome`,
          "VALOR_DUPLICADO",
          "Nome de opção duplicado."
        );
      }

      nomes.add(nome);
    }
  });
}

/* =========================================================
   VALIDAR SEO
========================================================= */

function validarSeo(
  valor: unknown,

  validador: ValidadorProduto
): void {
  const campo = "seo";

  const dados = validador.objeto(
    valor,
    campo,
    [
      "titulo",
      "descricao",
      "palavrasChave",
    ]
  );

  if (!dados) {
    return;
  }

  validador.texto(
    dados.titulo,
    `${campo}.titulo`,
    120,
    { nullable: true }
  );

  validador.texto(
    dados.descricao,
    `${campo}.descricao`,
    320,
    { nullable: true }
  );

  validador.listaTextos(
    dados.palavrasChave,
    `${campo}.palavrasChave`,
    30,
    100
  );
}

/* =========================================================
   VALIDAR ORIGEM DO CADASTRO

   A existência e a autorização da importação
   deverão ser verificadas pelo serviço.
========================================================= */

function validarOrigem(
  valor: unknown,

  validador: ValidadorProduto
): void {
  const campo = "origem";

  const dados = validador.objeto(
    valor,
    campo,
    [
      "tipo",
      "importacaoId",
    ]
  );

  if (!dados) {
    return;
  }

  validador.enumeracao(
    dados.tipo,
    `${campo}.tipo`,
    ORIGENS_PRODUTO
  );

  validador.identificador(
    dados.importacaoId,
    `${campo}.importacaoId`,
    true
  );

  if (
    dados.tipo === "manual" &&
    dados.importacaoId !== null
  ) {
    validador.adicionarErro(
      `${campo}.importacaoId`,
      "ORIGEM_INVALIDA",
      "Cadastros manuais não devem possuir importação vinculada."
    );
  }

  if (
    typeof dados.tipo === "string" &&
    ORIGENS_PRODUTO.some(
      (tipo) => tipo === dados.tipo
    ) &&
    dados.tipo !== "manual" &&
    dados.importacaoId === null
  ) {
    validador.adicionarErro(
      `${campo}.importacaoId`,
      "ORIGEM_INVALIDA",
      "Informe a importação correspondente."
    );
  }
}

/* =========================================================
   VALIDAR NOVO PRODUTO

   Recebe dados desconhecidos provenientes
   de uma requisição HTTP.

   Campos administrativos não fazem parte
   do contrato permitido.
========================================================= */

export function validarNovoProduto(
  valor: unknown
): ResultadoValidacaoProduto<NovoProduto> {
  const validador =
    new ValidadorProduto();

  const dados = validador.objeto(
    valor,
    "produto",
    [
      "tipo",
      "identificacao",
      "classificacao",
      "descricao",
      "fichaTecnica",
      "logistica",
      "precificacao",
      "estoque",
      "midiaIds",
      "opcoesVariacao",
      "seo",
      "origem",
    ]
  );

  if (!dados) {
    return {
      sucesso: false,

      erros: validador.obterErros(),
    };
  }

  validador.enumeracao(
    dados.tipo,
    "tipo",
    TIPOS_PRODUTO
  );

  validarIdentificacao(
    dados.identificacao,
    validador
  );

  validarClassificacao(
    dados.classificacao,
    validador
  );

  validarDescricao(
    dados.descricao,
    validador
  );

  validarFichaTecnica(
    dados.fichaTecnica,
    validador
  );

  validarLogistica(
    dados.logistica,
    validador
  );

  validarPrecificacaoInterna(
    dados.precificacao,
    "precificacao",
    validador
  );

  validarEstoque(
    dados.estoque,
    "estoque",
    validador
  );

  validador.listaIdentificadores(
    dados.midiaIds,
    "midiaIds",
    LIMITES_VALIDACAO_PRODUTO.maximoImagens
  );

  validarOpcoesVariacao(
    dados.opcoesVariacao,
    dados.tipo,
    validador
  );

  validarSeo(
    dados.seo,
    validador
  );

  validarOrigem(
    dados.origem,
    validador
  );

  if (!validador.valido()) {
    return {
      sucesso: false,

      erros: validador.obterErros(),
    };
  }

  return {
    sucesso: true,

    dados: structuredClone(
      valor
    ) as NovoProduto,
  };
}

/* =========================================================
   VALIDAR ALTERAÇÃO DE PRECIFICAÇÃO
========================================================= */

export function validarPrecificacaoProduto(
  valor: unknown,

  exigirPrecoVenda = false
): ResultadoValidacaoProduto<PrecificacaoProduto> {
  const validador =
    new ValidadorProduto();

  validarPrecificacaoInterna(
    valor,
    "precificacao",
    validador,
    exigirPrecoVenda
  );

  if (!validador.valido()) {
    return {
      sucesso: false,

      erros: validador.obterErros(),
    };
  }

  return {
    sucesso: true,

    dados: structuredClone(
      valor
    ) as PrecificacaoProduto,
  };
}

/* =========================================================
   VALIDAR VERSÃO ESPERADA

   Utilizada para controle de concorrência
   nas alterações administrativas.
========================================================= */

export function versaoProdutoValida(
  valor: unknown
): valor is number {
  return (
    typeof valor === "number" &&
    Number.isSafeInteger(valor) &&
    valor >= 1 &&
    valor < Number.MAX_SAFE_INTEGER
  );
}

/* =========================================================
   VALIDAR MÍDIAS PARA PUBLICAÇÃO

   Recebe mídias já resolvidas pelo backend.

   A existência do arquivo no Storage,
   sua propriedade e seu conteúdo deverão
   ser confirmados pelo serviço responsável.
========================================================= */

function validarMidiasPublicacao(
  produto: Produto,

  validador: ValidadorProduto
): void {
  const midias = produto.midias;

  if (
    !Array.isArray(midias) ||
    midias.length === 0 ||
    midias.length >
      LIMITES_VALIDACAO_PRODUTO.maximoImagens
  ) {
    validador.adicionarErro(
      "midias",
      "MIDIA_INVALIDA",
      "Informe uma lista válida de mídias."
    );

    return;
  }

  const principais = midias.filter(
    (midia) => midia.principal === true
  );

  if (
    principais.length !== 1 ||
    principais[0]?.tipo !== "imagem"
  ) {
    validador.adicionarErro(
      "midias",
      "MIDIA_INVALIDA",
      "O produto deve possuir exatamente uma imagem principal."
    );
  }

  const ids = new Set<string>();

  const ordens = new Set<number>();

  midias.forEach((midia, indice) => {
    const campo =
      `midias[${indice}]`;

    validador.identificador(
      midia.id,
      `${campo}.id`
    );

    validador.enumeracao(
      midia.tipo,
      `${campo}.tipo`,
      ["imagem", "video"]
    );

    validador.enumeracao(
      midia.origem,
      `${campo}.origem`,
      ["upload", "fornecedor"]
    );

    validador.booleano(
      midia.principal,
      `${campo}.principal`
    );

    if (ids.has(midia.id)) {
      validador.adicionarErro(
        `${campo}.id`,
        "VALOR_DUPLICADO",
        "Mídia duplicada."
      );
    }

    ids.add(midia.id);

    if (
      !Number.isSafeInteger(midia.ordem) ||
      midia.ordem < 0 ||
      midia.ordem >= midias.length ||
      ordens.has(midia.ordem)
    ) {
      validador.adicionarErro(
        `${campo}.ordem`,
        "MIDIA_INVALIDA",
        "Ordem de mídia inválida ou duplicada."
      );
    }

    ordens.add(midia.ordem);

    if (
      typeof midia.caminhoStorage !== "string" ||
      midia.caminhoStorage.trim().length === 0
    ) {
      validador.adicionarErro(
        `${campo}.caminhoStorage`,
        "MIDIA_INVALIDA",
        "A mídia deve possuir um arquivo gerenciado pela Inniger."
      );
    }

    if (
      !Number.isSafeInteger(midia.tamanhoBytes) ||
      midia.tamanhoBytes <= 0
    ) {
      validador.adicionarErro(
        `${campo}.tamanhoBytes`,
        "MIDIA_INVALIDA",
        "Tamanho de arquivo inválido."
      );
    }

    const tiposPermitidos =
      midia.tipo === "imagem"
        ? [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/avif",
          ]
        : [
            "video/mp4",
            "video/webm",
          ];

    if (
      !tiposPermitidos.includes(
        midia.mimeType
      )
    ) {
      validador.adicionarErro(
        `${campo}.mimeType`,
        "MIDIA_INVALIDA",
        "Formato de mídia não permitido."
      );
    }

    if (midia.tipo === "imagem") {
      for (const chave of [
        "larguraPixels",
        "alturaPixels",
      ] as const) {
        validador.numero(
          midia[chave],
          `${campo}.${chave}`,
          1,
          20000,
          { inteiro: true }
        );
      }
    }

    validador.texto(
      midia.descricaoAlternativa,
      `${campo}.descricaoAlternativa`,
      250,
      {
        permitirVazio:
          midia.tipo === "video",
      }
    );

    try {
      if (
        typeof midia.urlPublica !== "string" ||
        midia.urlPublica.length > 4096
      ) {
        throw new Error("URL_INVALIDA");
      }

      const url =
        new URL(midia.urlPublica);

      if (
        url.protocol !== "https:" ||
        url.username !== "" ||
        url.password !== "" ||
        url.port !== "" ||
        url.hash !== ""
      ) {
        throw new Error("URL_INVALIDA");
      }
    } catch {
      validador.adicionarErro(
        `${campo}.urlPublica`,
        "MIDIA_INVALIDA",
        "A mídia não possui uma URL pública HTTPS válida."
      );
    }
  });
}

/* =========================================================
   VALIDAR VARIAÇÕES PARA PUBLICAÇÃO

   As variações devem ser carregadas
   pelo backend, nunca aceitas diretamente
   do formulário de publicação.
========================================================= */

function validarVariacoesPublicacao(
  produto: Produto,

  variacoes: readonly VariacaoProduto[],

  validador: ValidadorProduto
): void {
  if (
    variacoes.length >
    LIMITES_VALIDACAO_PRODUTO.maximoVariacoes
  ) {
    validador.adicionarErro(
      "variacoes",
      "LIMITE_EXCEDIDO",
      "Quantidade máxima de variações excedida."
    );

    return;
  }

  if (produto.tipo === "simples") {
    if (variacoes.length > 0) {
      validador.adicionarErro(
        "variacoes",
        "VARIACAO_INVALIDA",
        "Produtos simples não podem possuir variações."
      );
    }

    return;
  }

  if (
    produto.opcoesVariacao.length === 0
  ) {
    validador.adicionarErro(
      "opcoesVariacao",
      "VARIACAO_INVALIDA",
      "Informe as opções do produto variável."
    );
  }

  const ativas = variacoes.filter(
    (variacao) => variacao.ativo === true
  );

  if (ativas.length === 0) {
    validador.adicionarErro(
      "variacoes",
      "VARIACAO_INVALIDA",
      "O produto precisa de pelo menos uma variação ativa."
    );
  }

  const skus = new Set<string>([
    produto.identificacao.sku.toUpperCase(),
  ]);

  const ids = new Set<string>();

  const combinacoes = new Set<string>();

  const opcoes = new Map(
    produto.opcoesVariacao.map(
      (opcao) => [
        opcao.id,
        new Set(opcao.valores),
      ]
    )
  );

  const midiaIds = new Set(
    produto.midias.map(
      (midia) => midia.id
    )
  );

  variacoes.forEach((variacao, indice) => {
    const campo =
      `variacoes[${indice}]`;

    validador.identificador(
      variacao.id,
      `${campo}.id`
    );

    validador.booleano(
      variacao.ativo,
      `${campo}.ativo`
    );

    if (
      variacao.produtoId !== produto.id
    ) {
      validador.adicionarErro(
        campo,
        "VARIACAO_INVALIDA",
        "A variação não pertence ao produto."
      );
    }

    if (ids.has(variacao.id)) {
      validador.adicionarErro(
        `${campo}.id`,
        "VALOR_DUPLICADO",
        "Variação duplicada."
      );
    }

    ids.add(variacao.id);

    validarSku(
      variacao.sku,
      `${campo}.sku`,
      validador
    );

    const sku =
      variacao.sku.toUpperCase();

    if (skus.has(sku)) {
      validador.adicionarErro(
        `${campo}.sku`,
        "VALOR_DUPLICADO",
        "SKU de variação duplicado."
      );
    }

    skus.add(sku);

    validarGtin(
      variacao.gtin,
      `${campo}.gtin`,
      validador
    );

    if (!variacao.ativo) {
      return;
    }

    validador.texto(
      variacao.nome,
      `${campo}.nome`,
      LIMITES_VALIDACAO_PRODUTO.nome
    );

    validarPrecificacaoInterna(
      variacao.precificacao,
      `${campo}.precificacao`,
      validador,
      true
    );

    validarEstoque(
      variacao.estoque,
      `${campo}.estoque`,
      validador,
      true
    );

    if (
      variacao.valores.length !==
      opcoes.size
    ) {
      validador.adicionarErro(
        `${campo}.valores`,
        "VARIACAO_INVALIDA",
        "A variação deve possuir um valor para cada opção."
      );
    }

    const opcoesUtilizadas =
      new Set<string>();

    for (const valor of variacao.valores) {
      const permitidos =
        opcoes.get(valor.opcaoId);

      if (
        !permitidos ||
        !permitidos.has(valor.valor) ||
        opcoesUtilizadas.has(valor.opcaoId)
      ) {
        validador.adicionarErro(
          `${campo}.valores`,
          "VARIACAO_INVALIDA",
          "Combinação de opções inválida."
        );
      }

      opcoesUtilizadas.add(
        valor.opcaoId
      );
    }

    const combinacao = JSON.stringify(
      variacao.valores
        .map(
          (valor) => [
            valor.opcaoId,
            valor.valor,
          ]
        )
        .sort(
          (a, b) =>
            a[0].localeCompare(b[0])
        )
    );

    if (combinacoes.has(combinacao)) {
      validador.adicionarErro(
        `${campo}.valores`,
        "VALOR_DUPLICADO",
        "Já existe uma variação ativa com essa combinação."
      );
    }

    combinacoes.add(combinacao);

    validador.listaIdentificadores(
      variacao.midiaIds,
      `${campo}.midiaIds`,
      LIMITES_VALIDACAO_PRODUTO.maximoImagens
    );

    for (const midiaId of variacao.midiaIds) {
      if (!midiaIds.has(midiaId)) {
        validador.adicionarErro(
          `${campo}.midiaIds`,
          "MIDIA_INVALIDA",
          "A variação referencia uma mídia inexistente."
        );
      }
    }
  });
}

/* =========================================================
   VALIDAR PRODUTO PARA PUBLICAÇÃO

   Recebe registros internos já carregados
   e validados pelo serviço de persistência.

   Não utilizar diretamente com req.body.
========================================================= */

export function validarProdutoParaPublicacao(
  produto: Produto,

  variacoes: readonly VariacaoProduto[]
): ResultadoValidacaoProduto<Produto> {
  const validador =
    new ValidadorProduto();

  if (
    produto.status !== "rascunho" &&
    produto.status !== "publicado"
  ) {
    validador.adicionarErro(
      "status",
      "PUBLICACAO_NAO_PERMITIDA",
      "O status atual não permite publicação."
    );
  }

  if (!versaoProdutoValida(produto.versao)) {
    validador.adicionarErro(
      "versao",
      "VALOR_INVALIDO",
      "Versão de produto inválida."
    );
  }

  /* =======================================================
     REVALIDAR DADOS COMERCIAIS
  ======================================================= */

  validarIdentificacao(
    produto.identificacao,
    validador
  );

  validarClassificacao(
    produto.classificacao,
    validador
  );

  validarDescricao(
    produto.descricao,
    validador
  );

  validarFichaTecnica(
    produto.fichaTecnica,
    validador
  );

  validarLogistica(
    produto.logistica,
    validador
  );

  validarSeo(
    produto.seo,
    validador
  );

  validarOrigem(
    produto.origem,
    validador
  );

  validarOpcoesVariacao(
    produto.opcoesVariacao,
    produto.tipo,
    validador
  );

  validador.enumeracao(
    produto.tipo,
    "tipo",
    TIPOS_PRODUTO
  );

  validarPrecificacaoInterna(
    produto.precificacao,
    "precificacao",
    validador,
    produto.tipo === "simples"
  );

  validarEstoque(
    produto.estoque,
    "estoque",
    validador,
    true
  );

  /* =======================================================
     CAMPOS OBRIGATÓRIOS PARA PUBLICAÇÃO
  ======================================================= */

  validador.identificador(
    produto.classificacao.categoriaId,
    "classificacao.categoriaId"
  );

  validador.texto(
    produto.descricao.completa,
    "descricao.completa",
    LIMITES_VALIDACAO_PRODUTO
      .descricaoCompleta,
    { multiline: true }
  );

  /* =======================================================
     REVISÃO ADMINISTRATIVA
  ======================================================= */

  if (
    produto.revisao.status !== "aprovado" ||
    !produto.revisao.revisadoPor ||
    !produto.revisao.revisadoEm
  ) {
    validador.adicionarErro(
      "revisao",
      "REVISAO_PENDENTE",
      "O produto precisa de revisão administrativa antes da publicação."
    );
  }

  /* =======================================================
     MÍDIAS E VARIAÇÕES
  ======================================================= */

  validarMidiasPublicacao(
    produto,
    validador
  );

  validarVariacoesPublicacao(
    produto,
    variacoes,
    validador
  );

  if (!validador.valido()) {
    return {
      sucesso: false,

      erros: validador.obterErros(),
    };
  }

  return {
    sucesso: true,

    dados: produto,
  };
}
