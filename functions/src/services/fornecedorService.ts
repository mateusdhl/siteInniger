import {
  FieldValue,
  type Transaction,
} from "firebase-admin/firestore";

import {
  adminDb,
} from "../config/firebaseAdmin";

import {
  PERMISSOES,
  type ContextoAutenticacao,
  type Permissao,
  type AdministradorAutenticado,
} from "../types/autenticacao";

import {
  VERSAO_SCHEMA_FORNECEDOR,
  STATUS_FORNECEDOR,
  type ConfiguracaoImportacaoFornecedor,
  TIPOS_FORNECEDOR,
  MODALIDADES_FORNECIMENTO,
  type NovoFornecedor,
  type Fornecedor,
  type FornecedorCadastrado,
  type IdentificacaoFornecedor,
  type ContatoFornecedor,
  type EnderecoFornecedor,
  type CondicoesComerciaisFornecedor,
  type LogisticaFornecedor,
} from "../types/fornecedor";

import {
  normalizarDominioUrl,
  normalizarDominiosPermitidos,
} from "../utils/validacaoUrl";

import { obterImportador } from "../importadores/registroImportadores";
import type { ValorAuditoria } from "../types/auditoria";

import {
  registrarAuditoriaEmTransacao,
} from "./auditoriaService";

/* =========================================================
   INNIGER - SERVIÇO ADMINISTRATIVO DE FORNECEDORES
========================================================= */

/* =========================================================
   COLEÇÕES
========================================================= */

const COLECOES = Object.freeze({
  fornecedores: "fornecedores",

  reservasCnpj: "reservasCnpjFornecedores",

  administradores: "administradores",
});

/* =========================================================
   CÓDIGOS DE ERRO
========================================================= */

export type CodigoErroFornecedor =
  | "DADOS_INVALIDOS"
  | "ACESSO_NEGADO"
  | "PERMISSAO_INSUFICIENTE"
  | "PERMISSOES_DESATUALIZADAS"
  | "CNPJ_DUPLICADO"
  | "FORNECEDOR_NAO_ENCONTRADO"
  | "VERSAO_DESATUALIZADA"
  | "ERRO_INTERNO";

/* =========================================================
   ERRO PERSONALIZADO
========================================================= */

export class ErroFornecedor extends Error {
  readonly codigo: CodigoErroFornecedor;

  readonly statusHttp: number;

  readonly campo: string | null;

  constructor(
    codigo: CodigoErroFornecedor,

    mensagem: string,

    statusHttp: number,

    campo: string | null = null,
  ) {
    super(mensagem);

    this.name = "ErroFornecedor";

    this.codigo = codigo;

    this.statusHttp = statusHttp;

    this.campo = campo;
  }
}

/* =========================================================
   MODELO DE GRAVAÇÃO
========================================================= */

type FornecedorParaGravacao = Omit<
  Fornecedor,
  "criadoEm" | "atualizadoEm"
> & {
  criadoEm: FieldValue;

  atualizadoEm: FieldValue;
};

/* =========================================================
   FUNÇÕES AUXILIARES DE VALIDAÇÃO
========================================================= */

function dadosInvalidos(
  campo: string,

  mensagem = "Valor inválido.",
): never {
  throw new ErroFornecedor(
    "DADOS_INVALIDOS",

    mensagem,

    400,

    campo,
  );
}

/* =========================================================
   VALIDAR OBJETO

   Rejeita propriedades desconhecidas para impedir
   alterações indevidas em campos administrativos.
========================================================= */

function validarObjeto(
  valor: unknown,

  campo: string,

  camposPermitidos: readonly string[],
): Record<string, unknown> {
  if (
    typeof valor !== "object" ||
    valor === null ||
    Array.isArray(valor)
  ) {
    dadosInvalidos(
      campo,

      "Objeto inválido.",
    );
  }

  const prototipo = Object.getPrototypeOf(valor);

  if (
    prototipo !== Object.prototype &&
    prototipo !== null
  ) {
    dadosInvalidos(campo);
  }

  const objeto = valor as Record<string, unknown>;

  for (const chave of Object.keys(objeto)) {
    if (!camposPermitidos.includes(chave)) {
      dadosInvalidos(
        `${campo}.${chave}`,

        "Campo não permitido.",
      );
    }
  }

  return objeto;
}

/* =========================================================
   VALIDAR TEXTO
========================================================= */

function validarTexto(
  valor: unknown,

  campo: string,

  tamanhoMaximo: number,
): string {
  if (typeof valor !== "string") {
    dadosInvalidos(campo);
  }

  const texto = valor.trim().normalize("NFC");

  if (
    texto.length === 0 ||
    texto.length > tamanhoMaximo
  ) {
    dadosInvalidos(campo);
  }

  for (
    let indice = 0;
    indice < texto.length;
    indice++
  ) {
    const codigo = texto.charCodeAt(indice);

    if (
      (codigo < 32 &&
        codigo !== 9 &&
        codigo !== 10 &&
        codigo !== 13) ||
      codigo === 127
    ) {
      dadosInvalidos(campo);
    }
  }

  return texto;
}

/* =========================================================
   VALIDAR TEXTO OPCIONAL
========================================================= */

function validarTextoOpcional(
  valor: unknown,

  campo: string,

  tamanhoMaximo: number,
): string | null {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return null;
  }

  if (
    typeof valor === "string" &&
    valor.trim() === ""
  ) {
    return null;
  }

  return validarTexto(
    valor,

    campo,

    tamanhoMaximo,
  );
}

/* =========================================================
   VALIDAR NÚMERO INTEIRO OPCIONAL
========================================================= */

function validarInteiroOpcional(
  valor: unknown,

  campo: string,

  minimo: number,

  maximo: number,
): number | null {
  if (
    valor === undefined ||
    valor === null
  ) {
    return null;
  }

  if (
    typeof valor !== "number" ||
    !Number.isSafeInteger(valor) ||
    valor < minimo ||
    valor > maximo
  ) {
    dadosInvalidos(campo);
  }

  return valor;
}

/* =========================================================
   VALIDAR BOOLEANO OPCIONAL
========================================================= */

function validarBooleanoOpcional(
  valor: unknown,

  campo: string,
): boolean | null {
  if (
    valor === undefined ||
    valor === null
  ) {
    return null;
  }

  if (typeof valor !== "boolean") {
    dadosInvalidos(campo);
  }

  return valor;
}

/* =========================================================
   VALIDAR LISTA DE TEXTOS
========================================================= */

function validarListaTextos(
  valor: unknown,

  campo: string,

  maximoItens = 30,

  maximoCaracteres = 120,
): string[] {
  if (
    !Array.isArray(valor) ||
    valor.length > maximoItens
  ) {
    dadosInvalidos(campo);
  }

  const textos = valor.map(
    (item: unknown, indice: number) =>
      validarTexto(
        item,

        `${campo}.${indice}`,

        maximoCaracteres,
      ),
  );

  return [...new Set(textos)];
}

/* =========================================================
   VALIDAR ENUMERAÇÃO
========================================================= */

function validarEnumeracao<T extends string>(
  valor: unknown,

  permitidos: readonly T[],

  campo: string,
): T {
  const encontrado = permitidos.find(
    (item) => item === valor,
  );

  if (encontrado === undefined) {
    dadosInvalidos(campo);
  }

  return encontrado;
}

/* =========================================================
   VALIDAR LISTA DE ENUMERAÇÕES
========================================================= */

function validarListaEnumeracoes<T extends string>(
  valor: unknown,

  permitidos: readonly T[],

  campo: string,
): T[] {
  if (
    !Array.isArray(valor) ||
    valor.length > permitidos.length
  ) {
    dadosInvalidos(campo);
  }

  const itens = valor.map(
    (item: unknown) =>
      validarEnumeracao(
        item,

        permitidos,

        campo,
      ),
  );

  return [...new Set(itens)];
}

/* =========================================================
   VALIDAR CNPJ

   Aceita CNPJ numérico e o formato alfanumérico.

   Armazena somente os 14 caracteres normalizados.
========================================================= */

function validarCnpj(
  valor: unknown,
): string | null {
  const texto = validarTextoOpcional(
    valor,

    "identificacao.cnpj",

    30,
  );

  if (texto === null) {
    return null;
  }

  const cnpj = texto
    .toUpperCase()
    .replace(/[./\-\s]/g, "");

  if (
    !/^[A-Z0-9]{12}[0-9]{2}$/.test(cnpj) ||
    /^([0-9])\1{13}$/.test(cnpj)
  ) {
    dadosInvalidos(
      "identificacao.cnpj",

      "CNPJ inválido.",
    );
  }

  function calcularDigito(
    base: string,

    pesos: readonly number[],
  ): number {
    let soma = 0;

    for (
      let indice = 0;
      indice < pesos.length;
      indice++
    ) {
      soma +=
        (base.charCodeAt(indice) - 48) *
        pesos[indice];
    }

    const resto = soma % 11;

    return resto < 2
      ? 0
      : 11 - resto;
  }

  const base = cnpj.slice(0, 12);

  const primeiroDigito = calcularDigito(
    base,

    [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
  );

  const segundoDigito = calcularDigito(
    `${base}${primeiroDigito}`,

    [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
  );

  if (
    cnpj !==
    `${base}${primeiroDigito}${segundoDigito}`
  ) {
    dadosInvalidos(
      "identificacao.cnpj",

      "Os dígitos verificadores do CNPJ são inválidos.",
    );
  }

  return cnpj;
}

/* =========================================================
   VALIDAR E-MAIL
========================================================= */

function validarEmail(
  valor: unknown,

  campo: string,
): string | null {
  const email = validarTextoOpcional(
    valor,

    campo,

    254,
  );

  if (email === null) {
    return null;
  }

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    dadosInvalidos(
      campo,

      "E-mail inválido.",
    );
  }

  const indice = email.lastIndexOf("@");

  return (
    email.slice(0, indice + 1) +
    email.slice(indice + 1).toLowerCase()
  );
}

/* =========================================================
   VALIDAR TELEFONE
========================================================= */

function validarTelefone(
  valor: unknown,

  campo: string,
): string | null {
  const telefone = validarTextoOpcional(
    valor,

    campo,

    40,
  );

  if (telefone === null) {
    return null;
  }

  if (
    !/^\+?[0-9().\s-]+$/.test(telefone)
  ) {
    dadosInvalidos(
      campo,

      "Telefone inválido.",
    );
  }

  const digitos = telefone.replace(/\D/g, "");

  if (
    digitos.length < 8 ||
    digitos.length > 15
  ) {
    dadosInvalidos(
      campo,

      "Quantidade de dígitos inválida.",
    );
  }

  return telefone.startsWith("+")
    ? `+${digitos}`
    : digitos;
}

/* =========================================================
   VALIDAR SITE

   O site é apenas uma informação cadastral.

   Não autoriza requisições externas nem habilita
   automaticamente a importação de produtos.
========================================================= */

function validarSite(
  valor: unknown,
): string | null {
  const site = validarTextoOpcional(
    valor,

    "identificacao.site",

    2048,
  );

  if (site === null) {
    return null;
  }

  let url: URL;

  try {
    url = new URL(site);
  } catch {
    dadosInvalidos(
      "identificacao.site",

      "Endereço de site inválido.",
    );
  }

  if (
    url.protocol !== "https:" ||
    url.username !== "" ||
    url.password !== "" ||
    url.port !== "" ||
    url.hash !== "" ||
    url.search !== ""
  ) {
    dadosInvalidos(
      "identificacao.site",

      "Informe um endereço HTTPS válido, sem credenciais ou parâmetros.",
    );
  }

  if (
    normalizarDominioUrl(url.hostname) === null
  ) {
    dadosInvalidos(
      "identificacao.site",

      "Domínio inválido.",
    );
  }

  return url.toString();
}

/* =========================================================
   VALIDAR IDENTIFICAÇÃO DO FORNECEDOR
========================================================= */

function validarIdentificacao(
  valor: unknown,
): IdentificacaoFornecedor {
  const dados = validarObjeto(
    valor,

    "identificacao",

    [
      "nomeFantasia",
      "razaoSocial",
      "cnpj",
      "inscricaoEstadual",
      "tipo",
      "site",
      "descricao",
    ],
  );

  return {
    nomeFantasia: validarTexto(
      dados.nomeFantasia,

      "identificacao.nomeFantasia",

      160,
    ),

    razaoSocial: validarTextoOpcional(
      dados.razaoSocial,

      "identificacao.razaoSocial",

      200,
    ),

    cnpj: validarCnpj(dados.cnpj),

    inscricaoEstadual: validarTextoOpcional(
      dados.inscricaoEstadual,

      "identificacao.inscricaoEstadual",

      30,
    ),

    tipo: validarEnumeracao(
      dados.tipo,

      TIPOS_FORNECEDOR,

      "identificacao.tipo",
    ),

    site: validarSite(dados.site),

    descricao: validarTextoOpcional(
      dados.descricao,

      "identificacao.descricao",

      5000,
    ),
  };
}

/* =========================================================
   VALIDAR CONTATO COMERCIAL
========================================================= */

function validarContato(
  valor: unknown,
): ContatoFornecedor {
  const dados = validarObjeto(
    valor,

    "contato",

    [
      "responsavel",
      "email",
      "telefone",
      "whatsapp",
      "emailPedidos",
      "emailFinanceiro",
    ],
  );

  return {
    responsavel: validarTextoOpcional(
      dados.responsavel,

      "contato.responsavel",

      160,
    ),

    email: validarEmail(
      dados.email,

      "contato.email",
    ),

    telefone: validarTelefone(
      dados.telefone,

      "contato.telefone",
    ),

    whatsapp: validarTelefone(
      dados.whatsapp,

      "contato.whatsapp",
    ),

    emailPedidos: validarEmail(
      dados.emailPedidos,

      "contato.emailPedidos",
    ),

    emailFinanceiro: validarEmail(
      dados.emailFinanceiro,

      "contato.emailFinanceiro",
    ),
  };
}

/* =========================================================
   VALIDAR ENDEREÇO
========================================================= */

function validarEndereco(
  valor: unknown,
): EnderecoFornecedor | null {
  if (
    valor === null ||
    valor === undefined
  ) {
    return null;
  }

  const dados = validarObjeto(
    valor,

    "endereco",

    [
      "cep",
      "logradouro",
      "numero",
      "complemento",
      "bairro",
      "cidade",
      "estado",
      "pais",
    ],
  );

  const pais = validarTexto(
    dados.pais,

    "endereco.pais",

    2,
  ).toUpperCase();

  if (!/^[A-Z]{2}$/.test(pais)) {
    dadosInvalidos(
      "endereco.pais",

      "Informe o código de país com duas letras.",
    );
  }

  let cep = validarTextoOpcional(
    dados.cep,

    "endereco.cep",

    20,
  );

  let estado = validarTextoOpcional(
    dados.estado,

    "endereco.estado",

    100,
  );

  if (pais === "BR") {
    if (cep !== null) {
      if (!/^\d{5}-?\d{3}$/.test(cep)) {
        dadosInvalidos(
          "endereco.cep",

          "CEP brasileiro inválido.",
        );
      }

      cep = cep.replace("-", "");
    }

    if (estado !== null) {
      estado = estado.toUpperCase();

      const estados = [
        "AC", "AL", "AP", "AM",
        "BA", "CE", "DF", "ES",
        "GO", "MA", "MT", "MS",
        "MG", "PA", "PB", "PR",
        "PE", "PI", "RJ", "RN",
        "RS", "RO", "RR", "SC",
        "SP", "SE", "TO",
      ];

      if (!estados.includes(estado)) {
        dadosInvalidos(
          "endereco.estado",

          "UF brasileira inválida.",
        );
      }
    }
  }

  return {
    cep,

    logradouro: validarTextoOpcional(
      dados.logradouro,

      "endereco.logradouro",

      200,
    ),

    numero: validarTextoOpcional(
      dados.numero,

      "endereco.numero",

      20,
    ),

    complemento: validarTextoOpcional(
      dados.complemento,

      "endereco.complemento",

      120,
    ),

    bairro: validarTextoOpcional(
      dados.bairro,

      "endereco.bairro",

      120,
    ),

    cidade: validarTextoOpcional(
      dados.cidade,

      "endereco.cidade",

      120,
    ),

    estado,

    pais,
  };
}

/* =========================================================
   VALIDAR CONDIÇÕES COMERCIAIS
========================================================= */

function validarCondicoesComerciais(
  valor: unknown,
): CondicoesComerciaisFornecedor {
  const dados = validarObjeto(
    valor,

    "condicoesComerciais",

    [
      "moeda",
      "pedidoMinimoCentavos",
      "quantidadeMinimaPedido",
      "formasPagamento",
      "prazoPagamentoDias",
      "descontoPadraoPontosBase",
      "aceitaDevolucao",
      "prazoDevolucaoDias",
      "observacoes",
    ],
  );

  const moeda = validarEnumeracao(
    dados.moeda,

    ["BRL"] as const,

    "condicoesComerciais.moeda",
  );

  const aceitaDevolucao =
    validarBooleanoOpcional(
      dados.aceitaDevolucao,

      "condicoesComerciais.aceitaDevolucao",
    );

  const prazoDevolucaoDias =
    validarInteiroOpcional(
      dados.prazoDevolucaoDias,

      "condicoesComerciais.prazoDevolucaoDias",

      0,

      3650,
    );

  if (
    aceitaDevolucao === false &&
    prazoDevolucaoDias !== null &&
    prazoDevolucaoDias > 0
  ) {
    dadosInvalidos(
      "condicoesComerciais.prazoDevolucaoDias",

      "Prazo incompatível com a política de devolução.",
    );
  }

  return {
    moeda,

    pedidoMinimoCentavos:
      validarInteiroOpcional(
        dados.pedidoMinimoCentavos,

        "condicoesComerciais.pedidoMinimoCentavos",

        0,

        100_000_000_000,
      ),

    quantidadeMinimaPedido:
      validarInteiroOpcional(
        dados.quantidadeMinimaPedido,

        "condicoesComerciais.quantidadeMinimaPedido",

        1,

        1_000_000,
      ),

    formasPagamento: validarListaTextos(
      dados.formasPagamento,

      "condicoesComerciais.formasPagamento",

      20,

      80,
    ),

    prazoPagamentoDias:
      validarInteiroOpcional(
        dados.prazoPagamentoDias,

        "condicoesComerciais.prazoPagamentoDias",

        0,

        3650,
      ),

    descontoPadraoPontosBase:
      validarInteiroOpcional(
        dados.descontoPadraoPontosBase,

        "condicoesComerciais.descontoPadraoPontosBase",

        0,

        10_000,
      ),

    aceitaDevolucao,

    prazoDevolucaoDias,

    observacoes: validarTextoOpcional(
      dados.observacoes,

      "condicoesComerciais.observacoes",

      5000,
    ),
  };
}

/* =========================================================
   VALIDAR LOGÍSTICA
========================================================= */

function validarLogistica(
  valor: unknown,
): LogisticaFornecedor {
  const dados = validarObjeto(
    valor,

    "logistica",

    [
      "modalidades",
      "prazoMinimoPreparacaoDias",
      "prazoMaximoPreparacaoDias",
      "entregaDiretaCliente",
      "embalagemDiscreta",
      "embalagemPersonalizada",
      "permiteRetirada",
      "possuiRastreamento",
      "transportadoras",
      "regioesAtendidas",
      "observacoes",
    ],
  );

  const modalidades =
    validarListaEnumeracoes(
      dados.modalidades,

      MODALIDADES_FORNECIMENTO,

      "logistica.modalidades",
    );

  const prazoMinimoPreparacaoDias =
    validarInteiroOpcional(
      dados.prazoMinimoPreparacaoDias,

      "logistica.prazoMinimoPreparacaoDias",

      0,

      3650,
    );

  const prazoMaximoPreparacaoDias =
    validarInteiroOpcional(
      dados.prazoMaximoPreparacaoDias,

      "logistica.prazoMaximoPreparacaoDias",

      0,

      3650,
    );

  if (
    prazoMinimoPreparacaoDias !== null &&
    prazoMaximoPreparacaoDias !== null &&
    prazoMinimoPreparacaoDias >
      prazoMaximoPreparacaoDias
  ) {
    dadosInvalidos(
      "logistica.prazoMaximoPreparacaoDias",

      "O prazo máximo não pode ser inferior ao mínimo.",
    );
  }

  const entregaDiretaCliente =
    validarBooleanoOpcional(
      dados.entregaDiretaCliente,

      "logistica.entregaDiretaCliente",
    );

  if (
    modalidades.includes("dropshipping") &&
    entregaDiretaCliente === false
  ) {
    dadosInvalidos(
      "logistica.entregaDiretaCliente",

      "Dropshipping exige compatibilidade com entrega direta ao cliente.",
    );
  }

  return {
    modalidades,

    prazoMinimoPreparacaoDias,

    prazoMaximoPreparacaoDias,

    entregaDiretaCliente,

    embalagemDiscreta:
      validarBooleanoOpcional(
        dados.embalagemDiscreta,

        "logistica.embalagemDiscreta",
      ),

    embalagemPersonalizada:
      validarBooleanoOpcional(
        dados.embalagemPersonalizada,

        "logistica.embalagemPersonalizada",
      ),

    permiteRetirada:
      validarBooleanoOpcional(
        dados.permiteRetirada,

        "logistica.permiteRetirada",
      ),

    possuiRastreamento:
      validarBooleanoOpcional(
        dados.possuiRastreamento,

        "logistica.possuiRastreamento",
      ),

    transportadoras: validarListaTextos(
      dados.transportadoras,

      "logistica.transportadoras",

      50,

      120,
    ),

    regioesAtendidas: validarListaTextos(
      dados.regioesAtendidas,

      "logistica.regioesAtendidas",

      100,

      120,
    ),

    observacoes: validarTextoOpcional(
      dados.observacoes,

      "logistica.observacoes",

      5000,
    ),
  };
}

/* =========================================================
   VALIDAR NOVO FORNECEDOR
========================================================= */

export function validarNovoFornecedor(
  valor: unknown,
): NovoFornecedor {
  const dados = validarObjeto(
    valor,

    "fornecedor",

    [
      "identificacao",
      "contato",
      "endereco",
      "condicoesComerciais",
      "logistica",
      "observacoesInternas",
    ],
  );

  return {
    identificacao: validarIdentificacao(
      dados.identificacao,
    ),

    contato: validarContato(
      dados.contato,
    ),

    endereco: validarEndereco(
      dados.endereco,
    ),

    condicoesComerciais:
      validarCondicoesComerciais(
        dados.condicoesComerciais,
      ),

    logistica: validarLogistica(
      dados.logistica,
    ),

    observacoesInternas:
      validarTextoOpcional(
        dados.observacoesInternas,

        "observacoesInternas",

        5000,
      ),
  };
}

/* =========================================================
   VALIDAR CONTEXTO ADMINISTRATIVO
========================================================= */

function obterAdministradorAutorizado(
  contexto: ContextoAutenticacao,
): AdministradorAutenticado {
  const usuario = contexto.usuario;

  if (
    usuario.perfil !== "administrador" ||
    !usuario.emailVerificado ||
    !contexto.appCheckValidado
  ) {
    throw new ErroFornecedor(
      "ACESSO_NEGADO",

      "Acesso administrativo não autorizado.",

      403,
    );
  }

  if (
    !usuario.permissoes.includes(
      PERMISSOES.FORNECEDORES_CRIAR,
    )
  ) {
    throw new ErroFornecedor(
      "PERMISSAO_INSUFICIENTE",

      "Você não possui permissão para cadastrar fornecedores.",

      403,
    );
  }

  return usuario;
}

/* =========================================================
   CADASTRAR FORNECEDOR
========================================================= */

export async function cadastrarFornecedor(
  dadosRecebidos: unknown,

  contexto: ContextoAutenticacao,
): Promise<FornecedorCadastrado> {
  /* =======================================================
     1. AUTORIZAÇÃO
  ======================================================= */

  const administrador =
    obterAdministradorAutorizado(contexto);

  /* =======================================================
     2. VALIDAÇÃO DOS DADOS
  ======================================================= */

  const dados = validarNovoFornecedor(
    dadosRecebidos,
  );

  /* =======================================================
     3. REFERÊNCIAS
  ======================================================= */

  const referenciaFornecedor = adminDb
    .collection(COLECOES.fornecedores)
    .doc();

  const referenciaAdministrador = adminDb
    .collection(COLECOES.administradores)
    .doc(administrador.uid);

  const referenciaCnpj =
    dados.identificacao.cnpj !== null
      ? adminDb
          .collection(COLECOES.reservasCnpj)
          .doc(dados.identificacao.cnpj)
      : null;

  /* =======================================================
     4. CONSTRUIR FORNECEDOR

     Configurações administrativas são determinadas
     exclusivamente pelo backend.
  ======================================================= */

  const fornecedor: FornecedorParaGravacao = {
    ...dados,

    id: referenciaFornecedor.id,

    versaoSchema: VERSAO_SCHEMA_FORNECEDOR,

    versao: 1,

    status: "pendente",

    /* =====================================================
       CONFIGURAÇÃO DE IMPORTAÇÃO
    ===================================================== */

    importacao: {
      habilitada: false,

      adaptadorId: null,

      tiposIntegracao: ["manual"],

      dominiosPermitidos: [],

      permiteImportacaoImagens: false,

      permiteImportacaoDescricoes: false,

      permiteImportacaoPrecos: false,

      permiteImportacaoEstoque: false,

      requerAutenticacaoExterna: false,
    },

    /* =====================================================
       CONFIGURAÇÃO DE SINCRONIZAÇÃO
    ===================================================== */

    sincronizacao: {
      habilitada: false,

      intervaloMinutos: null,

      atualizarPrecosFornecedor: false,

      atualizarDisponibilidadeFornecedor: false,

      atualizarEstoqueFornecedor: false,

      detectarAlteracoesConteudo: false,

      detectarAlteracoesImagens: false,
    },

    /* =====================================================
       CONTROLE DA SINCRONIZAÇÃO
    ===================================================== */

    controleSincronizacao: {
      status: "pendente",

      ultimaTentativaEm: null,

      ultimaSincronizacaoEm: null,

      proximaSincronizacaoEm: null,

      falhasConsecutivas: 0,

      ultimoCodigoErro: null,
    },

    /* =====================================================
       AUTORIZAÇÃO DE CONTEÚDO
    ===================================================== */

    autorizacaoConteudo: {
      imagens: "pendente",

      descricoes: "pendente",

      videos: "pendente",

      referenciaAutorizacao: null,

      observacoes: null,

      verificadoPor: null,

      verificadoEm: null,
    },

    /* =====================================================
       CONTROLE ADMINISTRATIVO
    ===================================================== */

    criadoPor: administrador.uid,

    atualizadoPor: administrador.uid,

    criadoEm: FieldValue.serverTimestamp(),

    atualizadoEm: FieldValue.serverTimestamp(),
  };

  /* =======================================================
     5. TRANSAÇÃO
  ======================================================= */

  await adminDb.runTransaction(
    async (transacao) => {
      /* ===================================================
         LEITURAS
      =================================================== */

      const documentoAdministrador =
        await transacao.get(
          referenciaAdministrador,
        );

      const documentoCnpj =
        referenciaCnpj !== null
          ? await transacao.get(
              referenciaCnpj,
            )
          : null;

      /* ===================================================
         VALIDAR ESTADO ADMINISTRATIVO
      =================================================== */

      const registroAdministrador =
        documentoAdministrador.data();

      if (
        !documentoAdministrador.exists ||
        !registroAdministrador ||
        registroAdministrador.uid !==
          administrador.uid ||
        registroAdministrador.status !==
          "ativo" ||
        registroAdministrador.cargo !==
          administrador.cargo
      ) {
        throw new ErroFornecedor(
          "ACESSO_NEGADO",

          "A conta administrativa não está autorizada.",

          403,
        );
      }

      if (
        registroAdministrador.versaoPermissoes !==
        administrador.versaoPermissoes
      ) {
        throw new ErroFornecedor(
          "PERMISSOES_DESATUALIZADAS",

          "As permissões foram atualizadas. Autentique-se novamente.",

          403,
        );
      }

      if (
        !Array.isArray(
          registroAdministrador.permissoes,
        ) ||
        !registroAdministrador.permissoes.includes(
          PERMISSOES.FORNECEDORES_CRIAR,
        )
      ) {
        throw new ErroFornecedor(
          "PERMISSAO_INSUFICIENTE",

          "A conta não possui permissão para cadastrar fornecedores.",

          403,
        );
      }

      /* ===================================================
         VERIFICAR DUPLICIDADE DO CNPJ
      =================================================== */

      if (documentoCnpj?.exists) {
        throw new ErroFornecedor(
          "CNPJ_DUPLICADO",

          "Já existe um fornecedor cadastrado com este CNPJ.",

          409,

          "identificacao.cnpj",
        );
      }

      /* ===================================================
         RESERVAR CNPJ
      =================================================== */

      if (referenciaCnpj !== null) {
        transacao.create(
          referenciaCnpj,

          {
            fornecedorId:
              referenciaFornecedor.id,

            criadoEm:
              FieldValue.serverTimestamp(),
          },
        );
      }

      /* ===================================================
         CRIAR FORNECEDOR
      =================================================== */

      transacao.create(
        referenciaFornecedor,

        fornecedor,
      );

      /* ===================================================
         AUDITORIA PERSISTENTE

         Utiliza o contrato de auditoria existente.

         Não registra contatos, documentos fiscais,
         condições comerciais ou observações internas.
      =================================================== */

      registrarAuditoriaEmTransacao(
        transacao,

        {
          categoria: "auditoria",

          modulo: "integracoes",

          acao: "OPERACAO_CONCLUIDA",

          severidade: "info",

          status: "sucesso",

          origem: "backend",

          descricao:
            "Fornecedor cadastrado com status pendente.",

          ator: {
            uid: administrador.uid,

            perfil: "administrador",
          },

          contexto: contexto.auditoria,

          entidade: {
            tipo: "fornecedor",

            id: referenciaFornecedor.id,
          },

          alteracoes: {
            camposAlterados: [
              "identificacao",
              "contato",
              "endereco",
              "condicoesComerciais",
              "logistica",
              "status",
              "importacao",
              "sincronizacao",
              "autorizacaoConteudo",
            ],

            depois: {
              status: fornecedor.status,

              versao: fornecedor.versao,
            },
          },
        },
      );
    },
  );

  /* =======================================================
     6. CONFIRMAR DATA DA GRAVAÇÃO
  ======================================================= */

  const documentoCriado =
    await referenciaFornecedor.get();

  if (
    !documentoCriado.exists ||
    !documentoCriado.createTime
  ) {
    throw new ErroFornecedor(
      "ERRO_INTERNO",

      "Não foi possível confirmar o cadastro do fornecedor.",

      500,
    );
  }

  /* =======================================================
     7. RESPOSTA ADMINISTRATIVA
  ======================================================= */

  return {
    id: referenciaFornecedor.id,

    nomeFantasia:
      fornecedor.identificacao.nomeFantasia,

    status: fornecedor.status,

    versao: fornecedor.versao,

    criadoEm: documentoCriado.createTime
      .toDate()
      .toISOString(),
  };
}
/* =========================================================
   GERENCIAMENTO DE FORNECEDORES
========================================================= */

function validarIdFornecedor(valor: unknown): string {
  if (typeof valor !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(valor)) {
    dadosInvalidos("fornecedorId");
  }
  return valor;
}

async function autorizarOperacaoFornecedor(
  transacao: Transaction,
  contexto: ContextoAutenticacao,
  permissao: Permissao,
): Promise<AdministradorAutenticado> {
  const usuario = contexto.usuario;
  if (usuario.perfil !== "administrador" || !usuario.emailVerificado ||
      !contexto.appCheckValidado) {
    throw new ErroFornecedor("ACESSO_NEGADO", "Acesso administrativo não autorizado.", 403);
  }
  const documento = await transacao.get(adminDb.collection(COLECOES.administradores).doc(usuario.uid));
  const registro = documento.data();
  if (!registro || registro.uid !== usuario.uid || registro.status !== "ativo" || registro.cargo !== usuario.cargo) {
    throw new ErroFornecedor("ACESSO_NEGADO", "Conta administrativa não autorizada.", 403);
  }
  if (registro.versaoPermissoes !== usuario.versaoPermissoes) {
    throw new ErroFornecedor("PERMISSOES_DESATUALIZADAS", "Autentique-se novamente.", 403);
  }
  if (!usuario.permissoes.includes(permissao) || !Array.isArray(registro.permissoes) || !registro.permissoes.includes(permissao)) {
    throw new ErroFornecedor("PERMISSAO_INSUFICIENTE", "Permissão insuficiente.", 403);
  }
  return usuario;
}

function fornecedorPersistido(valor: unknown, id: string): Fornecedor {
  const fornecedor = valor as Fornecedor | undefined;
  if (!fornecedor) {
    throw new ErroFornecedor("FORNECEDOR_NAO_ENCONTRADO", "Fornecedor não encontrado.", 404);
  }
  if (fornecedor.id !== id || fornecedor.versaoSchema !== VERSAO_SCHEMA_FORNECEDOR ||
      !Number.isSafeInteger(fornecedor.versao) || fornecedor.versao < 1 ||
      !STATUS_FORNECEDOR.includes(fornecedor.status)) {
    throw new ErroFornecedor("ERRO_INTERNO", "Cadastro inconsistente.", 500);
  }
  return fornecedor;
}

function respostaFornecedor(fornecedor: Fornecedor) {
  return {
    ...fornecedor,
    criadoEm: fornecedor.criadoEm.toDate().toISOString(),
    atualizadoEm: fornecedor.atualizadoEm.toDate().toISOString(),
    autorizacaoConteudo: {
      ...fornecedor.autorizacaoConteudo,
      verificadoEm: fornecedor.autorizacaoConteudo.verificadoEm?.toDate().toISOString() ?? null,
    },
    controleSincronizacao: {
      ...fornecedor.controleSincronizacao,
      ultimaTentativaEm: fornecedor.controleSincronizacao.ultimaTentativaEm?.toDate().toISOString() ?? null,
      ultimaSincronizacaoEm: fornecedor.controleSincronizacao.ultimaSincronizacaoEm?.toDate().toISOString() ?? null,
      proximaSincronizacaoEm: fornecedor.controleSincronizacao.proximaSincronizacaoEm?.toDate().toISOString() ?? null,
    },
  };
}

export async function consultarFornecedor(id: unknown, contexto: ContextoAutenticacao) {
  const fornecedorId = validarIdFornecedor(id);
  return adminDb.runTransaction(async (transacao) => {
    await autorizarOperacaoFornecedor(transacao, contexto, PERMISSOES.FORNECEDORES_VISUALIZAR);
    const documento = await transacao.get(adminDb.collection(COLECOES.fornecedores).doc(fornecedorId));
    return respostaFornecedor(fornecedorPersistido(documento.data(), fornecedorId));
  });
}

export async function listarFornecedores(valor: unknown, contexto: ContextoAutenticacao) {
  const dados = validarObjeto(valor, "filtros", ["limite", "cursor", "status"]);
  const limite = dados.limite ?? 25;
  if (typeof limite !== "number" || !Number.isSafeInteger(limite) || limite < 1 || limite > 100) {
    dadosInvalidos("limite");
  }
  const cursor = dados.cursor === null || dados.cursor === undefined ? null : validarIdFornecedor(dados.cursor);
  const status = dados.status === undefined ? null : validarEnumeracao(dados.status, STATUS_FORNECEDOR, "status");
  return adminDb.runTransaction(async (transacao) => {
    await autorizarOperacaoFornecedor(transacao, contexto, PERMISSOES.FORNECEDORES_VISUALIZAR);
    let consulta = adminDb.collection(COLECOES.fornecedores).orderBy("__name__");
    if (status !== null) consulta = consulta.where("status", "==", status);
    if (cursor !== null) consulta = consulta.startAfter(cursor);
    const resultado = await transacao.get(consulta.limit(limite + 1));
    const documentos = resultado.docs.slice(0, limite);
    return {
      fornecedores: documentos.map((doc) => respostaFornecedor(fornecedorPersistido(doc.data(), doc.id))),
      proximoCursor: resultado.size > limite ? documentos[documentos.length - 1].id : null,
    };
  });
}

function validarVersaoFornecedor(valor: unknown, fornecedor: Fornecedor): void {
  if (typeof valor !== "number" || !Number.isSafeInteger(valor) || valor < 1) dadosInvalidos("versaoEsperada");
  if (valor !== fornecedor.versao || valor >= Number.MAX_SAFE_INTEGER) {
    throw new ErroFornecedor("VERSAO_DESATUALIZADA", "Atualize os dados antes de continuar.", 409);
  }
}

export async function atualizarFornecedor(valor: unknown, contexto: ContextoAutenticacao) {
  const entrada = validarObjeto(valor, "atualizacao", ["fornecedorId", "versaoEsperada", "dados"]);
  const id = validarIdFornecedor(entrada.fornecedorId);
  const campos = ["identificacao", "contato", "endereco", "condicoesComerciais", "logistica", "observacoesInternas"];
  const alteracoes = validarObjeto(entrada.dados, "dados", campos);
  if (Object.keys(alteracoes).length === 0) dadosInvalidos("dados");
  return adminDb.runTransaction(async (transacao) => {
    const administrador = await autorizarOperacaoFornecedor(transacao, contexto, PERMISSOES.FORNECEDORES_EDITAR);
    const referencia = adminDb.collection(COLECOES.fornecedores).doc(id);
    const atual = fornecedorPersistido((await transacao.get(referencia)).data(), id);
    validarVersaoFornecedor(entrada.versaoEsperada, atual);
    const dados = validarNovoFornecedor({
      identificacao: atual.identificacao, contato: atual.contato, endereco: atual.endereco,
      condicoesComerciais: atual.condicoesComerciais, logistica: atual.logistica,
      observacoesInternas: atual.observacoesInternas, ...alteracoes,
    });
    const anterior = atual.identificacao.cnpj;
    const novo = dados.identificacao.cnpj;
    if (anterior !== novo) {
      const reservas = adminDb.collection(COLECOES.reservasCnpj);
      const antiga = anterior ? await transacao.get(reservas.doc(anterior)) : null;
      const futura = novo ? await transacao.get(reservas.doc(novo)) : null;
      if (antiga && antiga.data()?.fornecedorId !== id) throw new ErroFornecedor("ERRO_INTERNO", "Reserva fiscal inconsistente.", 500);
      if (futura?.exists) throw new ErroFornecedor("CNPJ_DUPLICADO", "CNPJ já cadastrado.", 409);
      if (antiga) transacao.delete(antiga.ref);
      if (novo) transacao.create(reservas.doc(novo), { fornecedorId: id, criadoEm: FieldValue.serverTimestamp() });
    }
    transacao.update(referencia, { ...dados, versao: atual.versao + 1, atualizadoPor: administrador.uid, atualizadoEm: FieldValue.serverTimestamp() });
    registrarAuditoriaEmTransacao(transacao, {
      categoria: "auditoria", modulo: "integracoes", acao: "OPERACAO_CONCLUIDA", severidade: "info", status: "sucesso", origem: "backend",
      descricao: "Dados cadastrais do fornecedor atualizados.", ator: { uid: administrador.uid, perfil: "administrador" }, contexto: contexto.auditoria,
      entidade: { tipo: "fornecedor", id }, alteracoes: { camposAlterados: Object.keys(alteracoes), antes: { versao: atual.versao }, depois: { versao: atual.versao + 1 } },
    });
    return { id, versao: atual.versao + 1 };
  });
}

export async function alterarStatusFornecedor(valor: unknown, contexto: ContextoAutenticacao) {
  const entrada = validarObjeto(valor, "status", ["fornecedorId", "versaoEsperada", "status", "motivo"]);
  const id = validarIdFornecedor(entrada.fornecedorId);
  const status = validarEnumeracao(entrada.status, STATUS_FORNECEDOR, "status");
  validarTexto(entrada.motivo, "motivo", 500);
  return adminDb.runTransaction(async (transacao) => {
    const administrador = await autorizarOperacaoFornecedor(transacao, contexto, PERMISSOES.FORNECEDORES_GERENCIAR);
    const referencia = adminDb.collection(COLECOES.fornecedores).doc(id);
    const atual = fornecedorPersistido((await transacao.get(referencia)).data(), id);
    validarVersaoFornecedor(entrada.versaoEsperada, atual);
    if (atual.status === status) return { id, status, versao: atual.versao };
    transacao.update(referencia, { status, versao: atual.versao + 1, atualizadoPor: administrador.uid, atualizadoEm: FieldValue.serverTimestamp() });
    registrarAuditoriaEmTransacao(transacao, {
      categoria: "auditoria", modulo: "integracoes", acao: "CONFIGURACAO_ALTERADA", severidade: "info", status: "sucesso", origem: "backend",
      descricao: "Status do fornecedor alterado.", ator: { uid: administrador.uid, perfil: "administrador" }, contexto: contexto.auditoria,
      entidade: { tipo: "fornecedor", id }, alteracoes: { camposAlterados: ["status"], antes: { status: atual.status, versao: atual.versao }, depois: { status, versao: atual.versao + 1 } },
    });
    return { id, status, versao: atual.versao + 1 };
  });
}

export async function atualizarImportacaoFornecedor(valor: unknown, contexto: ContextoAutenticacao) {
  const entrada = validarObjeto(valor, "integracao", ["fornecedorId", "versaoEsperada", "configuracao"]);
  const id = validarIdFornecedor(entrada.fornecedorId);
  const campos = ["habilitada", "adaptadorId", "tiposIntegracao", "dominiosPermitidos", "permiteImportacaoImagens", "permiteImportacaoDescricoes", "permiteImportacaoPrecos", "permiteImportacaoEstoque", "requerAutenticacaoExterna"];
  const dados = validarObjeto(entrada.configuracao, "configuracao", campos);
  function booleano(campo: string): boolean {
    const valor = dados[campo];
    if (typeof valor !== "boolean") dadosInvalidos(campo);
    return valor;
  }
  const habilitada = booleano("habilitada");
  const adaptadorId = dados.adaptadorId === null ? null : validarTexto(dados.adaptadorId, "adaptadorId", 128);
  const tipos = validarListaEnumeracoes(dados.tiposIntegracao, ["manual", "url"] as const, "tiposIntegracao");
  const dominios = Array.isArray(dados.dominiosPermitidos) && dados.dominiosPermitidos.length === 0 ? [] : normalizarDominiosPermitidos(dados.dominiosPermitidos);
  if (!dominios) dadosInvalidos("dominiosPermitidos");
  if (habilitada && (!adaptadorId || !tipos.includes("url") || dominios.length === 0)) dadosInvalidos("configuracao", "Informe adaptador e domínios autorizados.");
  if (adaptadorId !== null) {
    const adaptador = obterImportador(adaptadorId);
    if (!adaptador || !adaptador.identificacao.tiposIntegracao.includes("url")) dadosInvalidos("adaptadorId", "Adaptador indisponível.");
    if (!adaptador.identificacao.generico && dominios.some((dominio) => !adaptador.identificacao.dominiosSuportados.includes(dominio))) dadosInvalidos("dominiosPermitidos", "Domínio incompatível com o adaptador.");
  }
  const configuracao: ConfiguracaoImportacaoFornecedor = {
    habilitada, adaptadorId, tiposIntegracao: tipos, dominiosPermitidos: dominios,
    permiteImportacaoImagens: booleano("permiteImportacaoImagens"),
    permiteImportacaoDescricoes: booleano("permiteImportacaoDescricoes"),
    permiteImportacaoPrecos: booleano("permiteImportacaoPrecos"),
    permiteImportacaoEstoque: booleano("permiteImportacaoEstoque"),
    requerAutenticacaoExterna: booleano("requerAutenticacaoExterna"),
  };
  if (configuracao.habilitada && configuracao.requerAutenticacaoExterna) dadosInvalidos("requerAutenticacaoExterna", "Integração autenticada ainda indisponível.");
  return adminDb.runTransaction(async (transacao) => {
    const administrador = await autorizarOperacaoFornecedor(transacao, contexto, PERMISSOES.FORNECEDORES_CONFIGURAR_INTEGRACAO);
    const referencia = adminDb.collection(COLECOES.fornecedores).doc(id);
    const atual = fornecedorPersistido((await transacao.get(referencia)).data(), id);
    validarVersaoFornecedor(entrada.versaoEsperada, atual);
    // A autorização de conteúdo terá uma operação própria. Não habilitar cópia nesta etapa.
    if (configuracao.permiteImportacaoImagens || configuracao.permiteImportacaoDescricoes) dadosInvalidos("configuracao", "A importação de conteúdo depende de autorização específica.");
    transacao.update(referencia, { importacao: configuracao, versao: atual.versao + 1, atualizadoPor: administrador.uid, atualizadoEm: FieldValue.serverTimestamp() });
    registrarAuditoriaEmTransacao(transacao, {
      categoria: "auditoria", modulo: "integracoes", acao: "CONFIGURACAO_ALTERADA", severidade: "info", status: "sucesso", origem: "backend",
      descricao: "Configuração de importação do fornecedor alterada.", ator: { uid: administrador.uid, perfil: "administrador" }, contexto: contexto.auditoria,
      entidade: { tipo: "fornecedor", id }, alteracoes: { camposAlterados: ["importacao"], antes: { importacao: atual.importacao as unknown as ValorAuditoria, versao: atual.versao }, depois: { importacao: configuracao as unknown as ValorAuditoria, versao: atual.versao + 1 } },
    });
    return { id, versao: atual.versao + 1 };
  });
}
