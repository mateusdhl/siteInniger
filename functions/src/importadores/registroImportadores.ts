import {
  VERSAO_CONTRATO_IMPORTADOR,
} from "./contratoImportador";

import type {
  ImportadorProduto,
  RegistroImportador,
  CandidatoImportador,
  ContextoIdentificacaoImportador,
  ResultadoSelecaoImportador,
  InformacoesImportador,
} from "./contratoImportador";

import {
  PLATAFORMAS_FORNECEDOR,
  METODOS_EXTRACAO,
} from "../types/importacaoProduto";

import {
  TIPOS_INTEGRACAO_FORNECEDOR,
} from "../types/fornecedor";

/* =========================================================
   CONFIGURAÇÕES DO REGISTRO
========================================================= */

const CONFIGURACAO_REGISTRO = Object.freeze({
  maximoImportadores: 50,

  tamanhoMaximoId: 64,

  tamanhoMaximoNome: 120,

  tamanhoMaximoDescricao: 1000,

  tamanhoMaximoDominio: 253,

  maximoDominiosPorImportador: 100,

  prioridadeMinima: 0,

  prioridadeMaxima: 1000,

  confiancaMinima: 0,

  confiancaMaxima: 100,
});

/* =========================================================
   REGISTRO INTERNO

   A instância permanece exclusivamente no backend.

   Nenhum adaptador poderá ser registrado diretamente
   por uma requisição do frontend.
========================================================= */

const registros = new Map<
  string,
  RegistroImportador
>();

let registroBloqueado = false;

/* =========================================================
   VALIDAÇÃO DE IDENTIFICADORES
========================================================= */

function identificadorValido(
  valor: unknown
): valor is string {
  return (
    typeof valor === "string" &&
    valor.length > 0 &&
    valor.length <=
      CONFIGURACAO_REGISTRO.tamanhoMaximoId &&
    /^[a-z][a-z0-9_-]*$/.test(valor)
  );
}

/* =========================================================
   VALIDAÇÃO DE TEXTOS

   Rejeita caracteres de controle ASCII de 0 a 31
   e o caractere DEL (127).

   A validação é realizada sem expressões regulares
   contendo caracteres de controle.
========================================================= */

function textoValido(
  valor: unknown,
  tamanhoMaximo: number
): valor is string {
  if (
    typeof valor !== "string" ||
    valor.trim().length === 0 ||
    valor.length > tamanhoMaximo
  ) {
    return false;
  }

  for (
    let indice = 0;
    indice < valor.length;
    indice++
  ) {
    const codigo = valor.charCodeAt(indice);

    if (codigo <= 31 || codigo === 127) {
      return false;
    }
  }

  return true;
}

/* =========================================================
   NORMALIZAÇÃO DE DOMÍNIO

   Esta função verifica apenas o formato do domínio.

   A proteção SSRF e a resolução DNS segura serão
   implementadas em um serviço específico.
========================================================= */

function normalizarDominio(
  valor: unknown
): string | null {
  if (typeof valor !== "string") {
    return null;
  }

  const dominio = valor
    .trim()
    .toLowerCase()
    .replace(/\.$/, "");

  if (
    dominio.length === 0 ||
    dominio.length >
      CONFIGURACAO_REGISTRO.tamanhoMaximoDominio
  ) {
    return null;
  }

  if (
    dominio.includes("/") ||
    dominio.includes("\\") ||
    dominio.includes(":") ||
    dominio.includes("@") ||
    dominio.includes("*") ||
    dominio.includes("?") ||
    dominio.includes("#") ||
    dominio.includes("%")
  ) {
    return null;
  }

  const partes = dominio.split(".");

  if (partes.length < 2) {
    return null;
  }

  const formatoValido = partes.every(
    (parte) =>
      parte.length >= 1 &&
      parte.length <= 63 &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(
        parte
      )
  );

  if (!formatoValido) {
    return null;
  }

  const ultimaParte = partes[partes.length - 1];

  if (!/[a-z]/.test(ultimaParte)) {
    return null;
  }

  return dominio;
}

/* =========================================================
   VALIDAÇÃO DE LISTAS DE DOMÍNIOS
========================================================= */

function listaDominiosValida(
  dominios: unknown
): dominios is readonly string[] {
  if (!Array.isArray(dominios)) {
    return false;
  }

  if (
    dominios.length >
    CONFIGURACAO_REGISTRO.maximoDominiosPorImportador
  ) {
    return false;
  }

  const normalizados = Array.from(dominios).map(
    normalizarDominio
  );

  if (
    normalizados.some(
      (dominio) => dominio === null
    )
  ) {
    return false;
  }

  return (
    new Set(normalizados).size ===
    normalizados.length
  );
}

/* =========================================================
   CORRESPONDÊNCIA EXATA DE DOMÍNIOS

   Subdomínios deverão ser autorizados explicitamente.

   Exemplo:
   miess.com.br não autoriza automaticamente
   qualquer subdomínio de miess.com.br.
========================================================= */

function dominioCorrespondente(
  dominio: string,
  dominiosPermitidos: readonly string[]
): boolean {
  const dominioNormalizado =
    normalizarDominio(dominio);

  if (!dominioNormalizado) {
    return false;
  }

  return dominiosPermitidos.some(
    (permitido) =>
      normalizarDominio(permitido) ===
      dominioNormalizado
  );
}

/* =========================================================
   VALIDAÇÃO DE ENUMERAÇÕES
========================================================= */

function listaValoresValida<T extends string>(
  valores: unknown,
  permitidos: readonly T[]
): valores is readonly T[] {
  if (
    !Array.isArray(valores) ||
    valores.length === 0 ||
    valores.length > permitidos.length
  ) {
    return false;
  }

  const conjuntoPermitidos =
    new Set<string>(permitidos);

  const lista = Array.from(valores);

  const todosValidos = lista.every(
    (valor) =>
      typeof valor === "string" &&
      conjuntoPermitidos.has(valor)
  );

  return (
    todosValidos &&
    new Set(lista).size === lista.length
  );
}

/* =========================================================
   VALIDAÇÃO DE VERSÃO
========================================================= */

function versaoValida(
  valor: unknown
): valor is string {
  return (
    typeof valor === "string" &&
    valor.length <= 50 &&
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(
      valor
    )
  );
}

/* =========================================================
   VALIDAÇÃO DAS CAPACIDADES
========================================================= */

const CAPACIDADES_OBRIGATORIAS = [
  "identificacao",
  "classificacao",
  "descricoes",
  "fichaTecnica",
  "atributos",
  "precos",
  "precosAtacado",
  "disponibilidade",
  "quantidadeEstoque",
  "imagens",
  "videos",
  "variacoes",
  "dimensoes",
  "seo",
] as const;

function capacidadesValidas(
  capacidades: unknown
): boolean {
  if (
    typeof capacidades !== "object" ||
    capacidades === null ||
    Array.isArray(capacidades)
  ) {
    return false;
  }

  const dados = capacidades as Record<
    string,
    unknown
  >;

  return CAPACIDADES_OBRIGATORIAS.every(
    (capacidade) =>
      Object.prototype.hasOwnProperty.call(
        dados,
        capacidade
      ) &&
      typeof dados[capacidade] === "boolean"
  );
}

/* =========================================================
   VALIDAR IMPORTADOR

   Verifica se o adaptador respeita o contrato
   definido pela arquitetura da Inniger.
========================================================= */

function validarImportador(
  importador: ImportadorProduto
): void {
  if (
    typeof importador !== "object" ||
    importador === null
  ) {
    throw new Error("IMPORTADOR_INVALIDO");
  }

  const identificacao =
    importador.identificacao;

  if (
    typeof identificacao !== "object" ||
    identificacao === null
  ) {
    throw new Error(
      "IDENTIFICACAO_IMPORTADOR_INVALIDA"
    );
  }

  if (!identificadorValido(identificacao.id)) {
    throw new Error(
      "ID_IMPORTADOR_INVALIDO"
    );
  }

  if (
    !textoValido(
      identificacao.nome,
      CONFIGURACAO_REGISTRO.tamanhoMaximoNome
    )
  ) {
    throw new Error(
      "NOME_IMPORTADOR_INVALIDO"
    );
  }

  if (
    !textoValido(
      identificacao.descricao,
      CONFIGURACAO_REGISTRO.tamanhoMaximoDescricao
    )
  ) {
    throw new Error(
      "DESCRICAO_IMPORTADOR_INVALIDA"
    );
  }

  if (!versaoValida(identificacao.versao)) {
    throw new Error(
      "VERSAO_IMPORTADOR_INVALIDA"
    );
  }

  if (
    identificacao.versaoContrato !==
    VERSAO_CONTRATO_IMPORTADOR
  ) {
    throw new Error(
      "CONTRATO_IMPORTADOR_INCOMPATIVEL"
    );
  }

  if (
    !listaValoresValida(
      identificacao.plataformas,
      PLATAFORMAS_FORNECEDOR
    )
  ) {
    throw new Error(
      "PLATAFORMAS_IMPORTADOR_INVALIDAS"
    );
  }

  if (
    !listaValoresValida(
      identificacao.tiposIntegracao,
      TIPOS_INTEGRACAO_FORNECEDOR
    )
  ) {
    throw new Error(
      "TIPOS_INTEGRACAO_INVALIDOS"
    );
  }

  if (
    !listaValoresValida(
      identificacao.metodosExtracao,
      METODOS_EXTRACAO
    )
  ) {
    throw new Error(
      "METODOS_EXTRACAO_INVALIDOS"
    );
  }

  if (
    !listaDominiosValida(
      identificacao.dominiosSuportados
    )
  ) {
    throw new Error(
      "DOMINIOS_IMPORTADOR_INVALIDOS"
    );
  }

  if (
    typeof identificacao.generico !==
    "boolean"
  ) {
    throw new Error(
      "TIPO_IMPORTADOR_INVALIDO"
    );
  }

  if (
    !identificacao.generico &&
    identificacao.dominiosSuportados.length === 0
  ) {
    throw new Error(
      "IMPORTADOR_SEM_DOMINIOS"
    );
  }

  if (
    !Number.isSafeInteger(
      identificacao.prioridade
    ) ||
    identificacao.prioridade <
      CONFIGURACAO_REGISTRO.prioridadeMinima ||
    identificacao.prioridade >
      CONFIGURACAO_REGISTRO.prioridadeMaxima
  ) {
    throw new Error(
      "PRIORIDADE_IMPORTADOR_INVALIDA"
    );
  }

  if (
    !capacidadesValidas(
      importador.capacidades
    )
  ) {
    throw new Error(
      "CAPACIDADES_IMPORTADOR_INVALIDAS"
    );
  }

  if (
    typeof importador.verificarCompatibilidade !==
      "function" ||
    typeof importador.importar !== "function"
  ) {
    throw new Error(
      "METODOS_IMPORTADOR_INVALIDOS"
    );
  }
}

/* =========================================================
   REGISTRAR IMPORTADOR

   Deve ser chamado apenas durante a inicialização
   controlada do backend.
========================================================= */

export function registrarImportador(
  importador: ImportadorProduto,
  habilitado = true
): void {
  if (registroBloqueado) {
    throw new Error(
      "REGISTRO_IMPORTADORES_BLOQUEADO"
    );
  }

  if (typeof habilitado !== "boolean") {
    throw new Error(
      "STATUS_IMPORTADOR_INVALIDO"
    );
  }

  validarImportador(importador);

  const id = importador.identificacao.id;

  if (registros.has(id)) {
    throw new Error(
      "IMPORTADOR_JA_REGISTRADO"
    );
  }

  if (
    registros.size >=
    CONFIGURACAO_REGISTRO.maximoImportadores
  ) {
    throw new Error(
      "LIMITE_IMPORTADORES_EXCEDIDO"
    );
  }

  const identificacao = Object.freeze({
    ...importador.identificacao,

    plataformas: Object.freeze([
      ...importador.identificacao.plataformas,
    ]),

    tiposIntegracao: Object.freeze([
      ...importador.identificacao.tiposIntegracao,
    ]),

    dominiosSuportados: Object.freeze([
      ...importador.identificacao.dominiosSuportados,
    ]),

    metodosExtracao: Object.freeze([
      ...importador.identificacao.metodosExtracao,
    ]),
  });

  const importadorProtegido:
    ImportadorProduto = Object.freeze({
      identificacao,

      capacidades: Object.freeze({
        ...importador.capacidades,
      }),

      verificarCompatibilidade:
        importador.verificarCompatibilidade.bind(
          importador
        ),

      importar:
        importador.importar.bind(importador),
    });

  const registro: RegistroImportador =
    Object.freeze({
      importador: importadorProtegido,

      habilitado,
    });

  registros.set(id, registro);
}

/* =========================================================
   BLOQUEAR REGISTRO

   Após a inicialização, impede novos registros
   durante o processamento das requisições.
========================================================= */

export function bloquearRegistroImportadores(): void {
  registroBloqueado = true;
}

/* =========================================================
   VERIFICAR ESTADO DO REGISTRO
========================================================= */

export function registroImportadoresBloqueado():
  boolean {
  return registroBloqueado;
}

/* =========================================================
   VERIFICAR EXISTÊNCIA
========================================================= */

export function importadorRegistrado(
  id: string
): boolean {
  if (!identificadorValido(id)) {
    return false;
  }

  return registros.has(id);
}

/* =========================================================
   OBTER IMPORTADOR HABILITADO
========================================================= */

export function obterImportador(
  id: string
): ImportadorProduto | null {
  if (!identificadorValido(id)) {
    return null;
  }

  const registro = registros.get(id);

  if (!registro || !registro.habilitado) {
    return null;
  }

  return registro.importador;
}

/* =========================================================
   LISTAR IMPORTADORES

   Retorna apenas informações administrativas.

   Não retorna funções executáveis.
========================================================= */

export function listarImportadores(
  somenteHabilitados = true
): InformacoesImportador[] {
  return Array.from(registros.values())
    .filter(
      (registro) =>
        !somenteHabilitados ||
        registro.habilitado
    )
    .map((registro) => {
      const {
        identificacao,
        capacidades,
      } = registro.importador;

      return {
        id: identificacao.id,

        nome: identificacao.nome,

        descricao: identificacao.descricao,

        versao: identificacao.versao,

        plataformas: [
          ...identificacao.plataformas,
        ],

        tiposIntegracao: [
          ...identificacao.tiposIntegracao,
        ],

        capacidades: {
          ...capacidades,
        },

        generico: identificacao.generico,

        habilitado: registro.habilitado,
      };
    })
    .sort((a, b) =>
      a.id.localeCompare(b.id)
    );
}

/* =========================================================
   VALIDAR CONTEXTO DE SELEÇÃO

   Confirma a correspondência entre a URL,
   o domínio informado e o fornecedor autorizado.

   Não substitui a validação segura de URLs.
========================================================= */

function contextoAutorizado(
  contexto: ContextoIdentificacaoImportador
): boolean {
  try {
    const endereco = new URL(contexto.url);

    if (
      endereco.protocol !== "https:" ||
      endereco.username !== "" ||
      endereco.password !== "" ||
      endereco.port !== "" ||
      endereco.hash !== ""
    ) {
      return false;
    }

    const dominioUrl = normalizarDominio(
      endereco.hostname
    );

    const dominioContexto =
      normalizarDominio(contexto.dominio);

    if (
      !dominioUrl ||
      !dominioContexto ||
      dominioUrl !== dominioContexto
    ) {
      return false;
    }

    if (
      !textoValido(
        contexto.fornecedor.id,
        128
      )
    ) {
      return false;
    }

    if (
      !listaDominiosValida(
        contexto.fornecedor.dominiosPermitidos
      )
    ) {
      return false;
    }

    if (
      contexto.fornecedor.adaptadorId !== null &&
      !identificadorValido(
        contexto.fornecedor.adaptadorId
      )
    ) {
      return false;
    }

    if (
      contexto.plataformaDetectada !== null &&
      !PLATAFORMAS_FORNECEDOR.includes(
        contexto.plataformaDetectada
      )
    ) {
      return false;
    }

    return dominioCorrespondente(
      dominioUrl,
      contexto.fornecedor.dominiosPermitidos
    );
  } catch {
    return false;
  }
}

/* =========================================================
   AVALIAR COMPATIBILIDADE

   A compatibilidade é avaliada somente após
   a autorização do domínio.
========================================================= */

function avaliarImportador(
  importador: ImportadorProduto,
  contexto: ContextoIdentificacaoImportador
): CandidatoImportador | null {
  const identificacao =
    importador.identificacao;

  if (
    !identificacao.tiposIntegracao.includes(
      "url"
    )
  ) {
    return null;
  }

  if (
    !identificacao.generico ||
    identificacao.dominiosSuportados.length > 0
  ) {
    if (
      !dominioCorrespondente(
        contexto.dominio,
        identificacao.dominiosSuportados
      )
    ) {
      return null;
    }
  }

  try {
    const resultado =
      importador.verificarCompatibilidade(
        contexto
      );

    if (
      !resultado ||
      resultado.compativel !== true
    ) {
      return null;
    }

    if (
      !Number.isFinite(resultado.confianca) ||
      resultado.confianca <
        CONFIGURACAO_REGISTRO.confiancaMinima ||
      resultado.confianca >
        CONFIGURACAO_REGISTRO.confiancaMaxima
    ) {
      return null;
    }

    if (
      !PLATAFORMAS_FORNECEDOR.includes(
        resultado.plataforma
      ) ||
      !identificacao.plataformas.includes(
        resultado.plataforma
      )
    ) {
      return null;
    }

    if (
      !textoValido(
        resultado.motivo,
        500
      )
    ) {
      return null;
    }

    return {
      importador,

      confianca: resultado.confianca,

      prioridade: identificacao.prioridade,

      plataforma: resultado.plataforma,

      motivo: resultado.motivo,
    };
  } catch {
    console.error(
      "FALHA_COMPATIBILIDADE_IMPORTADOR",
      {
        importadorId: identificacao.id,
      }
    );

    return null;
  }
}

/* =========================================================
   ORDENAR CANDIDATOS

   Ordem:
   1. Adaptadores específicos.
   2. Maior confiança.
   3. Maior prioridade.
   4. Identificador, para desempate determinístico.
========================================================= */

function ordenarCandidatos(
  candidatos: CandidatoImportador[]
): CandidatoImportador[] {
  return [...candidatos].sort((a, b) => {
    const aGenerico =
      a.importador.identificacao.generico;

    const bGenerico =
      b.importador.identificacao.generico;

    if (aGenerico !== bGenerico) {
      return aGenerico ? 1 : -1;
    }

    if (a.confianca !== b.confianca) {
      return b.confianca - a.confianca;
    }

    if (a.prioridade !== b.prioridade) {
      return b.prioridade - a.prioridade;
    }

    return a.importador.identificacao.id
      .localeCompare(
        b.importador.identificacao.id
      );
  });
}

/* =========================================================
   SELECIONAR IMPORTADOR

   Se houver adaptador explicitamente configurado
   para o fornecedor, não haverá substituição
   silenciosa por outro adaptador.

   O importador genérico somente poderá ser
   selecionado para um domínio previamente autorizado.
========================================================= */

export function selecionarImportador(
  contexto: ContextoIdentificacaoImportador
): ResultadoSelecaoImportador {
  if (!registroBloqueado) {
    return {
      sucesso: false,

      codigo: "ERRO_INTERNO",

      mensagem:
        "Registro de importadores não inicializado.",
    };
  }

  if (!contextoAutorizado(contexto)) {
    return {
      sucesso: false,

      codigo: "DOMINIO_NAO_AUTORIZADO",

      mensagem:
        "O domínio informado não está autorizado.",
    };
  }

  const adaptadorConfigurado =
    contexto.fornecedor.adaptadorId;

  /* =======================================================
     ADAPTADOR EXPLICITAMENTE CONFIGURADO
  ======================================================= */

  if (adaptadorConfigurado !== null) {
    const registro = registros.get(
      adaptadorConfigurado
    );

    if (!registro) {
      return {
        sucesso: false,

        codigo: "ADAPTADOR_NAO_ENCONTRADO",

        mensagem:
          "O importador configurado não foi encontrado.",
      };
    }

    if (!registro.habilitado) {
      return {
        sucesso: false,

        codigo: "IMPORTACAO_DESABILITADA",

        mensagem:
          "O importador configurado está desabilitado.",
      };
    }

    const candidato = avaliarImportador(
      registro.importador,
      contexto
    );

    if (!candidato) {
      return {
        sucesso: false,

        codigo: "ADAPTADOR_NAO_ENCONTRADO",

        mensagem:
          "O importador configurado não é compatível.",
      };
    }

    return {
      sucesso: true,

      candidato,
    };
  }

  /* =======================================================
     SELEÇÃO AUTOMÁTICA
  ======================================================= */

  const candidatos: CandidatoImportador[] =
    [];

  for (const registro of registros.values()) {
    if (!registro.habilitado) {
      continue;
    }

    const candidato = avaliarImportador(
      registro.importador,
      contexto
    );

    if (candidato) {
      candidatos.push(candidato);
    }
  }

  const ordenados =
    ordenarCandidatos(candidatos);

  const selecionado = ordenados[0];

  if (!selecionado) {
    return {
      sucesso: false,

      codigo: "ADAPTADOR_NAO_ENCONTRADO",

      mensagem:
        "Nenhum importador autorizado é compatível com este fornecedor.",
    };
  }

  return {
    sucesso: true,

    candidato: selecionado,
  };
}