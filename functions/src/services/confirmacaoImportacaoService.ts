import {
  FieldValue,
  Timestamp,
} from "firebase-admin/firestore";

import {
  createHash,
} from "node:crypto";

import {
  adminDb,
} from "../config/firebaseAdmin";

import {
  PERMISSOES,
  type ContextoAutenticacao,
  type AdministradorAutenticado,
} from "../types/autenticacao";

import {
  VERSAO_SCHEMA_PRODUTO,
  type Produto,
  type ProdutoCadastrado,
  type NovoProduto,
} from "../types/produto";

import type {
  ImportacaoProduto,
} from "../types/importacaoProduto";

import {
  validarNovoProduto,
} from "../utils/validacaoProduto";

import {
  registrarAuditoriaEmTransacao,
} from "./auditoriaService";

/* =========================================================
   INNIGER — CONFIRMAÇÃO DE PRODUTO IMPORTADO

   Responsabilidades:

   - Validar a autorização administrativa.
   - Validar os dados revisados.
   - Verificar a propriedade da importação.
   - Verificar a versão da importação.
   - Verificar a validade da importação.
   - Verificar o estado do fornecedor.
   - Impedir a reutilização da importação.
   - Reservar SKU e slug.
   - Reservar identificadores externos.
   - Criar o produto como rascunho.
   - Registrar auditoria persistente.
   - Executar as gravações atomicamente.
========================================================= */

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const COLECOES = Object.freeze({
  produtos: "produtos",

  importacoes: "importacoesProdutos",

  administradores: "administradores",

  fornecedores: "fornecedores",

  reservasSku: "reservasSku",

  reservasSlug: "reservasSlug",

  reservasIdentificadoresExternos:
    "reservasIdentificadoresExternos",
});

const LIMITES = Object.freeze({
  identificador: 128,

  observacao: 2000,

  tamanhoIdentificadorExterno: 500,
});

/* =========================================================
   PERMISSÕES OBRIGATÓRIAS
========================================================= */

const PERMISSOES_OBRIGATORIAS = [
  PERMISSOES.PRODUTOS_IMPORTAR,

  PERMISSOES.PRODUTOS_CRIAR,
] as const;

/* =========================================================
   CONTRATO DE ENTRADA
========================================================= */

export interface ConfirmarCadastroImportado {
  importacaoId: string;

  versaoEsperada: number;

  produto: NovoProduto;

  observacao: string | null;

  confirmouInformacoes: boolean;

  confirmouAvisos: boolean;
}

/* =========================================================
   CONTRATO DE RESPOSTA
========================================================= */

export interface ProdutoImportadoCadastrado
  extends ProdutoCadastrado {
  importacaoId: string;

  fornecedorId: string;

  versaoImportacao: number;
}

/* =========================================================
   CÓDIGOS DE ERRO
========================================================= */

export type CodigoErroConfirmacaoImportacao =
  | "DADOS_INVALIDOS"
  | "ACESSO_NEGADO"
  | "PERMISSAO_INSUFICIENTE"
  | "PERMISSOES_DESATUALIZADAS"
  | "IMPORTACAO_NAO_ENCONTRADA"
  | "IMPORTACAO_INDISPONIVEL"
  | "IMPORTACAO_EXPIRADA"
  | "IMPORTACAO_CONSUMIDA"
  | "VERSAO_DESATUALIZADA"
  | "FORNECEDOR_INDISPONIVEL"
  | "REVISAO_NAO_CONFIRMADA"
  | "VARIACOES_NAO_IMPLEMENTADAS"
  | "MIDIAS_NAO_IMPLEMENTADAS"
  | "ESTOQUE_INICIAL_NAO_PERMITIDO"
  | "SKU_DUPLICADO"
  | "SLUG_DUPLICADO"
  | "PRODUTO_EXTERNO_DUPLICADO"
  | "ERRO_INTERNO";

/* =========================================================
   ERRO PERSONALIZADO
========================================================= */

export class ErroConfirmacaoImportacao
  extends Error {
  readonly codigo:
    CodigoErroConfirmacaoImportacao;

  readonly statusHttp: number;

  constructor(
    codigo: CodigoErroConfirmacaoImportacao,

    mensagem: string,

    statusHttp: number,
  ) {
    super(mensagem);

    this.name =
      "ErroConfirmacaoImportacao";

    this.codigo = codigo;

    this.statusHttp = statusHttp;
  }
}

/* =========================================================
   MODELO DE GRAVAÇÃO
========================================================= */

type ProdutoParaGravacao = Omit<
  Produto,
  "criadoEm" | "atualizadoEm"
> & {
  criadoEm: FieldValue;

  atualizadoEm: FieldValue;
};

/* =========================================================
   IDENTIFICADORES EXTERNOS

   Identificadores utilizados exclusivamente
   para prevenir duplicidades por fornecedor.

   Não substituem o SKU interno.
========================================================= */

interface IdentificadorExterno {
  tipo:
    | "produto_externo_id"
    | "sku_externo"
    | "referencia_fornecedor"
    | "url_origem";

  valor: string;

  chave: string;
}

/* =========================================================
   RESULTADO INTERNO DA TRANSAÇÃO
========================================================= */

interface ResultadoTransacao {
  produtoId: string;

  fornecedorId: string;

  importacaoId: string;

  versaoImportacao: number;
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

function identificadorValido(
  valor: unknown,
): valor is string {
  return (
    typeof valor === "string" &&
    valor.length > 0 &&
    valor.length <=
      LIMITES.identificador &&
    /^[a-zA-Z0-9_-]+$/.test(valor)
  );
}

function versaoValida(
  valor: unknown,
): valor is number {
  return (
    typeof valor === "number" &&
    Number.isSafeInteger(valor) &&
    valor >= 1 &&
    valor < Number.MAX_SAFE_INTEGER
  );
}

/* =========================================================
   VALIDAR OBSERVAÇÃO
========================================================= */

function validarObservacao(
  valor: unknown,
): string | null {
  if (valor === null) {
    return null;
  }

  if (
    typeof valor !== "string" ||
    valor.length > LIMITES.observacao
  ) {
    throw new ErroConfirmacaoImportacao(
      "DADOS_INVALIDOS",

      "A observação da revisão é inválida.",

      400,
    );
  }

  const texto = valor
    .replace(
      // eslint-disable-next-line no-control-regex -- Remove caracteres de controle durante a sanitização do texto.
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,
      "",
    )
    .trim();

  return texto || null;
}

/* =========================================================
   VALIDAR AUTORIZAÇÃO ADMINISTRATIVA

   O contexto deve ser produzido exclusivamente
   pelos middlewares do backend.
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
    throw new ErroConfirmacaoImportacao(
      "ACESSO_NEGADO",

      "Acesso administrativo não autorizado.",

      403,
    );
  }

  const possuiPermissoes =
    PERMISSOES_OBRIGATORIAS.every(
      (permissao) =>
        usuario.permissoes.includes(
          permissao,
        ),
    );

  if (!possuiPermissoes) {
    throw new ErroConfirmacaoImportacao(
      "PERMISSAO_INSUFICIENTE",

      "Você não possui permissão para confirmar o cadastro importado.",

      403,
    );
  }

  return usuario;
}

/* =========================================================
   VALIDAR SOLICITAÇÃO

   Não aceita campos administrativos arbitrários.

   Os dados do produto são validados pelo mesmo
   validador utilizado no cadastro manual.
========================================================= */

export function validarConfirmacaoImportacao(
  valor: unknown,
): ConfirmarCadastroImportado {
  if (!ehObjeto(valor)) {
    throw new ErroConfirmacaoImportacao(
      "DADOS_INVALIDOS",

      "A solicitação de confirmação é inválida.",

      400,
    );
  }

  const camposPermitidos = new Set([
    "importacaoId",

    "versaoEsperada",

    "produto",

    "observacao",

    "confirmouInformacoes",

    "confirmouAvisos",
  ]);

  if (
    Object.keys(valor).some(
      (campo) =>
        !camposPermitidos.has(campo),
    )
  ) {
    throw new ErroConfirmacaoImportacao(
      "DADOS_INVALIDOS",

      "A solicitação contém campos não permitidos.",

      400,
    );
  }

  if (
    !identificadorValido(
      valor.importacaoId,
    ) ||

    !versaoValida(
      valor.versaoEsperada,
    )
  ) {
    throw new ErroConfirmacaoImportacao(
      "DADOS_INVALIDOS",

      "O identificador ou a versão da importação é inválido.",

      400,
    );
  }

  if (
    valor.confirmouInformacoes !== true ||
    valor.confirmouAvisos !== true
  ) {
    throw new ErroConfirmacaoImportacao(
      "REVISAO_NAO_CONFIRMADA",

      "Confirme a revisão das informações e dos avisos.",

      400,
    );
  }

  if (!ehObjeto(valor.produto)) {
    throw new ErroConfirmacaoImportacao(
      "DADOS_INVALIDOS",

      "Os dados revisados do produto são inválidos.",

      400,
    );
  }

  /* =======================================================
     ORIGEM CONTROLADA PELO BACKEND

     Não confia na origem informada pelo cliente.
  ======================================================= */

  const dadosParaValidacao = {
    ...valor.produto,

    origem: {
      tipo: "importacao_url",

      importacaoId:
        valor.importacaoId,
    },
  };

  const validacao =
    validarNovoProduto(
      dadosParaValidacao,
    );

  if (!validacao.sucesso) {
    throw new ErroConfirmacaoImportacao(
      "DADOS_INVALIDOS",

      "Os dados revisados do produto não atendem às regras de cadastro.",

      400,
    );
  }

  const produto = validacao.dados;

  /* =======================================================
     CONTROLE DE VARIAÇÕES
  ======================================================= */

  if (
    produto.tipo !== "simples" ||
    produto.opcoesVariacao.length > 0
  ) {
    throw new ErroConfirmacaoImportacao(
      "VARIACOES_NAO_IMPLEMENTADAS",

      "A confirmação de produtos com variações ainda não está disponível.",

      400,
    );
  }

  /* =======================================================
     CONTROLE DE MÍDIAS
  ======================================================= */

  if (produto.midiaIds.length > 0) {
    throw new ErroConfirmacaoImportacao(
      "MIDIAS_NAO_IMPLEMENTADAS",

      "As mídias precisam ser processadas pelo serviço de armazenamento.",

      400,
    );
  }

  /* =======================================================
     CONTROLE DO ESTOQUE
  ======================================================= */

  if (
    produto.estoque.quantidadeFisica !== 0 ||
    produto.estoque.permitirVendaSemEstoque ||
    produto.estoque.modalidade !== "proprio" ||
    !produto.estoque.controlarEstoque
  ) {
    throw new ErroConfirmacaoImportacao(
      "ESTOQUE_INICIAL_NAO_PERMITIDO",

      "O produto deverá ser cadastrado com estoque próprio controlado, sem saldo inicial e sem venda sem estoque.",

      400,
    );
  }

  return {
    importacaoId:
      valor.importacaoId,

    versaoEsperada:
      valor.versaoEsperada,

    produto,

    observacao:
      validarObservacao(
        valor.observacao,
      ),

    confirmouInformacoes: true,

    confirmouAvisos: true,
  };
}

/* =========================================================
   VALIDAR REGISTRO ADMINISTRATIVO ATUAL

   Executado dentro da transação.

   Protege contra alterações concorrentes
   nas permissões administrativas.
========================================================= */

function validarRegistroAdministrador(
  registro: unknown,

  administrador: AdministradorAutenticado,
): void {
  if (
    !ehObjeto(registro) ||

    registro.uid !== administrador.uid ||

    registro.status !== "ativo" ||

    registro.cargo !== administrador.cargo
  ) {
    throw new ErroConfirmacaoImportacao(
      "ACESSO_NEGADO",

      "A conta administrativa não está autorizada.",

      403,
    );
  }

  if (
    registro.versaoPermissoes !==
      administrador.versaoPermissoes
  ) {
    throw new ErroConfirmacaoImportacao(
      "PERMISSOES_DESATUALIZADAS",

      "As permissões foram atualizadas. Autentique-se novamente.",

      403,
    );
  }

  const permissoes =
    registro.permissoes;

  if (
    !Array.isArray(permissoes) ||

    !PERMISSOES_OBRIGATORIAS.every(
      (permissao) =>
        permissoes.includes(
          permissao,
        ),
    )
  ) {
    throw new ErroConfirmacaoImportacao(
      "PERMISSAO_INSUFICIENTE",

      "A conta não possui as permissões necessárias.",

      403,
    );
  }
}

/* =========================================================
   VALIDAR IMPORTAÇÃO PERSISTIDA
========================================================= */

function validarImportacaoPersistida(
  importacao: ImportacaoProduto,

  solicitacao: ConfirmarCadastroImportado,

  administrador: AdministradorAutenticado,

  agora: Timestamp,
): void {
  if (
    importacao.id !==
      solicitacao.importacaoId ||

    importacao.solicitadoPor !==
      administrador.uid
  ) {
    throw new ErroConfirmacaoImportacao(
      "IMPORTACAO_NAO_ENCONTRADA",

      "Importação não encontrada.",

      404,
    );
  }

  if (
    importacao.consumidoEm !== null ||

    importacao.consumidoPor !== null ||

    importacao.destino.produtoId !== null
  ) {
    throw new ErroConfirmacaoImportacao(
      "IMPORTACAO_CONSUMIDA",

      "Esta importação já foi utilizada.",

      409,
    );
  }

  if (
    importacao.versao !==
      solicitacao.versaoEsperada
  ) {
    throw new ErroConfirmacaoImportacao(
      "VERSAO_DESATUALIZADA",

      "A importação foi alterada. Atualize a consulta antes de confirmar.",

      409,
    );
  }

  if (
    importacao.status === "expirada" ||

    !(importacao.expiraEm instanceof Timestamp) ||

    importacao.expiraEm.toMillis() <=
      agora.toMillis()
  ) {
    throw new ErroConfirmacaoImportacao(
      "IMPORTACAO_EXPIRADA",

      "O prazo de utilização desta importação terminou.",

      409,
    );
  }

  if (
    (
      importacao.status !== "concluida" &&
      importacao.status !== "parcial"
    ) ||

    importacao.dados === null ||

    importacao.destino.finalidade !==
      "novo_produto" ||

    importacao.origem.tipoIntegracao !==
      "url"
  ) {
    throw new ErroConfirmacaoImportacao(
      "IMPORTACAO_INDISPONIVEL",

      "Esta importação não está disponível para cadastro.",

      409,
    );
  }

  if (
    !identificadorValido(
      importacao.origem.fornecedorId,
    )
  ) {
    throw new ErroConfirmacaoImportacao(
      "ERRO_INTERNO",

      "A origem da importação é inválida.",

      500,
    );
  }

  if (
    importacao.dados.identificacao
      .tipoProduto === "variavel" ||

    importacao.dados.variacoes.length > 0 ||

    importacao.dados.opcoesVariacao.length > 0
  ) {
    throw new ErroConfirmacaoImportacao(
      "VARIACOES_NAO_IMPLEMENTADAS",

      "A importação contém variações que precisam de tratamento específico.",

      409,
    );
  }
}

/* =========================================================
   VALIDAR FORNECEDOR

   Confirma que o fornecedor continua ativo
   e com importações habilitadas.
========================================================= */

function validarFornecedor(
  registro: unknown,
): void {
  if (
    !ehObjeto(registro) ||

    registro.status !== "ativo" ||

    !ehObjeto(registro.importacao) ||

    registro.importacao.habilitada !== true
  ) {
    throw new ErroConfirmacaoImportacao(
      "FORNECEDOR_INDISPONIVEL",

      "O fornecedor não está disponível para confirmação da importação.",

      409,
    );
  }
}

/* =========================================================
   NORMALIZAR IDENTIFICADOR EXTERNO
========================================================= */

function normalizarIdentificadorExterno(
  valor: unknown,
): string | null {
  if (typeof valor !== "string") {
    return null;
  }

  const texto = valor
    .normalize("NFKC")
    .trim();

  if (
    !texto ||

    texto.length >
      LIMITES.tamanhoIdentificadorExterno ||

    // eslint-disable-next-line no-control-regex -- Rejeita caracteres de controle em identificadores externos.
    /[\u0000-\u001F\u007F]/.test(texto)
  ) {
    return null;
  }

  return texto;
}

/* =========================================================
   NORMALIZAR URL PARA DUPLICIDADE

   Remove parâmetros de consulta e fragmentos
   exclusivamente para a comparação.

   Não realiza requisições externas.
========================================================= */

function normalizarUrlReferencia(
  valor: string | null,
): string | null {
  if (!valor) {
    return null;
  }

  try {
    const url = new URL(valor);

    if (
      url.protocol !== "https:" ||

      url.username ||

      url.password ||

      url.port
    ) {
      return null;
    }

    url.search = "";

    url.hash = "";

    url.pathname =
      url.pathname.replace(/\/+$/, "") ||
      "/";

    return url.href;

  } catch {
    return null;
  }
}

/* =========================================================
   GERAR RESERVAS EXTERNAS

   A chave é calculada pelo backend.

   Inclui fornecedor, tipo e valor para evitar
   colisões entre fornecedores diferentes.
========================================================= */

function obterIdentificadoresExternos(
  importacao: ImportacaoProduto,
): IdentificadorExterno[] {
  const dados = importacao.dados;

  if (!dados) {
    return [];
  }

  const fornecedorId =
    importacao.origem.fornecedorId;

  const identificadores =
    new Map<string, IdentificadorExterno>();

  function adicionar(
    tipo: IdentificadorExterno["tipo"],

    valor: string | null,
  ): void {
    if (!valor) {
      return;
    }

    const chave = createHash("sha256")
      .update(
        JSON.stringify([
          fornecedorId,

          tipo,

          valor,
        ]),
      )
      .digest("hex");

    identificadores.set(
      chave,

      {
        tipo,

        valor,

        chave,
      },
    );
  }

  adicionar(
    "produto_externo_id",

    normalizarIdentificadorExterno(
      dados.identificacao.produtoExternoId,
    ),
  );

  adicionar(
    "sku_externo",

    normalizarIdentificadorExterno(
      dados.identificacao.skuExterno,
    ),
  );

  adicionar(
    "referencia_fornecedor",

    normalizarIdentificadorExterno(
      dados.identificacao.referencia,
    ),
  );

  adicionar(
    "url_origem",

    normalizarUrlReferencia(
      importacao.origem.urlOriginal,
    ),
  );

  adicionar(
    "url_origem",

    normalizarUrlReferencia(
      importacao.origem.urlFinal,
    ),
  );

  return Array.from(
    identificadores.values(),
  );
}

/* =========================================================
   CONSTRUIR PRODUTO

   Campos administrativos são definidos
   exclusivamente pelo backend.
========================================================= */

function construirProduto(
  produtoId: string,

  solicitacao: ConfirmarCadastroImportado,

  administrador: AdministradorAutenticado,
): ProdutoParaGravacao {
  const dados = solicitacao.produto;

  return {
    id: produtoId,

    versaoSchema:
      VERSAO_SCHEMA_PRODUTO,

    versao: 1,

    tipo: "simples",

    status: "rascunho",

    identificacao: {
      ...dados.identificacao,

      sku:
        dados.identificacao.sku
          .trim()
          .toUpperCase(),

      slug:
        dados.identificacao.slug.trim(),
    },

    classificacao:
      dados.classificacao,

    descricao:
      dados.descricao,

    fichaTecnica:
      dados.fichaTecnica,

    logistica:
      dados.logistica,

    precificacao:
      dados.precificacao,

    estoque: {
      ...dados.estoque,

      modalidade: "proprio",

      controlarEstoque: true,

      quantidadeFisica: 0,

      quantidadeReservada: 0,

      permitirVendaSemEstoque: false,
    },

    midias: [],

    opcoesVariacao: [],

    seo:
      dados.seo,

    origem: {
      tipo: "importacao_url",

      importacaoId:
        solicitacao.importacaoId,
    },

    rastreabilidade: [],

    revisao: {
      status: "pendente",

      revisadoPor: null,

      revisadoEm: null,

      observacao: null,
    },

    disponivelParaVenda: false,

    destaque: false,

    criadoPor:
      administrador.uid,

    atualizadoPor:
      administrador.uid,

    publicadoPor: null,

    arquivadoPor: null,

    criadoEm:
      FieldValue.serverTimestamp(),

    atualizadoEm:
      FieldValue.serverTimestamp(),

    publicadoEm: null,

    arquivadoEm: null,
  };
}

/* =========================================================
   CONFIRMAR CADASTRO IMPORTADO

   Operação transacional.

   Todas as leituras são realizadas antes
   das operações de gravação.
========================================================= */

export async function confirmarCadastroImportado(
  dadosRecebidos: unknown,

  contexto: ContextoAutenticacao,
): Promise<ProdutoImportadoCadastrado> {
  /* =======================================================
     1. AUTORIZAÇÃO
  ======================================================= */

  const administrador =
    obterAdministradorAutorizado(
      contexto,
    );

  /* =======================================================
     2. VALIDAR SOLICITAÇÃO
  ======================================================= */

  const solicitacao =
    validarConfirmacaoImportacao(
      dadosRecebidos,
    );

  /* =======================================================
     3. REFERÊNCIAS DO FIRESTORE
  ======================================================= */

  const referenciaImportacao =
    adminDb
      .collection(
        COLECOES.importacoes,
      )
      .doc(
        solicitacao.importacaoId,
      );

  const referenciaAdministrador =
    adminDb
      .collection(
        COLECOES.administradores,
      )
      .doc(
        administrador.uid,
      );

  const referenciaProduto =
    adminDb
      .collection(
        COLECOES.produtos,
      )
      .doc();

  const produto =
    construirProduto(
      referenciaProduto.id,

      solicitacao,

      administrador,
    );

  const sku =
    produto.identificacao.sku;

  const slug =
    produto.identificacao.slug;

  const referenciaSku =
    adminDb
      .collection(
        COLECOES.reservasSku,
      )
      .doc(sku);

  const referenciaSlug =
    adminDb
      .collection(
        COLECOES.reservasSlug,
      )
      .doc(slug);

  /* =======================================================
     4. EXECUTAR TRANSAÇÃO
  ======================================================= */

  const resultado =
    await adminDb.runTransaction<
      ResultadoTransacao
    >(
      async (transacao) => {
        const agora =
          Timestamp.now();

        /* =================================================
           LEITURAS INICIAIS
        ================================================= */

        const [
          documentoAdministrador,

          documentoImportacao,
        ] = await transacao.getAll(
          referenciaAdministrador,

          referenciaImportacao,
        );

        /* =================================================
           VALIDAR ADMINISTRADOR
        ================================================= */

        validarRegistroAdministrador(
          documentoAdministrador.data(),

          administrador,
        );

        /* =================================================
           VALIDAR EXISTÊNCIA DA IMPORTAÇÃO
        ================================================= */

        if (!documentoImportacao.exists) {
          throw new ErroConfirmacaoImportacao(
            "IMPORTACAO_NAO_ENCONTRADA",

            "Importação não encontrada.",

            404,
          );
        }

        const registro =
          documentoImportacao.data();

        if (!registro) {
          throw new ErroConfirmacaoImportacao(
            "IMPORTACAO_NAO_ENCONTRADA",

            "Importação não encontrada.",

            404,
          );
        }

        const importacao =
          registro as ImportacaoProduto;

        validarImportacaoPersistida(
          importacao,

          solicitacao,

          administrador,

          agora,
        );

        /* =================================================
           REFERÊNCIA DO FORNECEDOR
        ================================================= */

        const fornecedorId =
          importacao.origem.fornecedorId;

        const referenciaFornecedor =
          adminDb
            .collection(
              COLECOES.fornecedores,
            )
            .doc(fornecedorId);

        /* =================================================
           IDENTIFICADORES EXTERNOS
        ================================================= */

        const identificadoresExternos =
          obterIdentificadoresExternos(
            importacao,
          );

        if (
          identificadoresExternos.length === 0
        ) {
          throw new ErroConfirmacaoImportacao(
            "IMPORTACAO_INDISPONIVEL",

            "Não existem referências externas suficientes para confirmar a origem do produto.",

            409,
          );
        }

        const referenciasExternas =
          identificadoresExternos.map(
            (identificador) =>
              adminDb
                .collection(
                  COLECOES
                    .reservasIdentificadoresExternos,
                )
                .doc(
                  identificador.chave,
                ),
          );

        /* =================================================
           LEITURAS COMPLEMENTARES
        ================================================= */

        const [
          documentoFornecedor,

          documentoSku,

          documentoSlug,

          ...documentosExternos
        ] = await transacao.getAll(
          referenciaFornecedor,

          referenciaSku,

          referenciaSlug,

          ...referenciasExternas,
        );

        /* =================================================
           VALIDAR FORNECEDOR
        ================================================= */

        validarFornecedor(
          documentoFornecedor.data(),
        );

        /* =================================================
           VERIFICAR SKU
        ================================================= */

        if (documentoSku.exists) {
          throw new ErroConfirmacaoImportacao(
            "SKU_DUPLICADO",

            "Já existe um produto utilizando este SKU.",

            409,
          );
        }

        /* =================================================
           VERIFICAR SLUG
        ================================================= */

        if (documentoSlug.exists) {
          throw new ErroConfirmacaoImportacao(
            "SLUG_DUPLICADO",

            "Já existe um produto utilizando este slug.",

            409,
          );
        }

        /* =================================================
           VERIFICAR IDENTIFICADORES EXTERNOS
        ================================================= */

        if (
          documentosExternos.some(
            (documento) =>
              documento.exists,
          )
        ) {
          throw new ErroConfirmacaoImportacao(
            "PRODUTO_EXTERNO_DUPLICADO",

            "Já existe um produto cadastrado com uma referência correspondente deste fornecedor.",

            409,
          );
        }

        /* =================================================
           REVALIDAR PRAZO ANTES DAS GRAVAÇÕES
        ================================================= */

        if (
          !importacao.expiraEm ||

          importacao.expiraEm.toMillis() <=
            Timestamp.now().toMillis()
        ) {
          throw new ErroConfirmacaoImportacao(
            "IMPORTACAO_EXPIRADA",

            "A importação expirou durante a confirmação.",

            409,
          );
        }

        const novaVersaoImportacao =
          importacao.versao + 1;

        /* =================================================
           RESERVAR SKU
        ================================================= */

        transacao.create(
          referenciaSku,

          {
            sku,

            produtoId:
              referenciaProduto.id,

            criadoEm:
              FieldValue.serverTimestamp(),
          },
        );

        /* =================================================
           RESERVAR SLUG
        ================================================= */

        transacao.create(
          referenciaSlug,

          {
            slug,

            produtoId:
              referenciaProduto.id,

            criadoEm:
              FieldValue.serverTimestamp(),
          },
        );

        /* =================================================
           RESERVAR IDENTIFICADORES EXTERNOS
        ================================================= */

        for (
          let indice = 0;

          indice <
            identificadoresExternos.length;

          indice++
        ) {
          const identificador =
            identificadoresExternos[indice];

          const referencia =
            referenciasExternas[indice];

          transacao.create(
            referencia,

            {
              fornecedorId,

              tipo:
                identificador.tipo,

              chave:
                identificador.chave,

              produtoId:
                referenciaProduto.id,

              importacaoId:
                importacao.id,

              criadoPor:
                administrador.uid,

              criadoEm:
                FieldValue.serverTimestamp(),
            },
          );
        }

        /* =================================================
           CRIAR PRODUTO COMO RASCUNHO
        ================================================= */

        transacao.create(
          referenciaProduto,

          produto,
        );

        /* =================================================
           CONSUMIR IMPORTAÇÃO

           O estado da extração permanece preservado.

           Os campos consumidoEm e consumidoPor
           impedem uma segunda utilização.
        ================================================= */

        transacao.update(
          referenciaImportacao,

          {
            versao:
              novaVersaoImportacao,

            "destino.produtoId":
              referenciaProduto.id,

            consumidoEm:
              FieldValue.serverTimestamp(),

            consumidoPor:
              administrador.uid,

            atualizadoEm:
              FieldValue.serverTimestamp(),
          },
        );

        /* =================================================
           AUDITORIA PERSISTENTE

           Não registra descrições completas,
           credenciais ou URLs externas.
        ================================================= */

        registrarAuditoriaEmTransacao(
          transacao,

          {
            categoria: "auditoria",

            modulo: "produtos",

            acao: "PRODUTO_CRIADO",

            severidade: "info",

            status: "sucesso",

            origem: "backend",

            descricao:
              "Produto importado cadastrado como rascunho após confirmação administrativa.",

            ator: {
              uid:
                administrador.uid,

              perfil:
                "administrador",
            },

            contexto:
              contexto.auditoria,

            entidade: {
              tipo: "produto",

              id:
                referenciaProduto.id,
            },

            alteracoes: {
              camposAlterados: [
                "identificacao",

                "classificacao",

                "descricao",

                "fichaTecnica",

                "logistica",

                "precificacao",

                "estoque",

                "seo",

                "origem",

                "status",
              ],

              depois: {
                sku,

                slug,

                tipo:
                  produto.tipo,

                status:
                  produto.status,

                versao:
                  produto.versao,

                importacaoId:
                  importacao.id,

                fornecedorId,

                versaoImportacao:
                  novaVersaoImportacao,

                confirmouInformacoes:
                  solicitacao.confirmouInformacoes,

                confirmouAvisos:
                  solicitacao.confirmouAvisos,
              },
            },
          },
        );

        /* =================================================
           PRESERVAR OBSERVAÇÃO ADMINISTRATIVA
        ================================================= */

        if (solicitacao.observacao !== null) {
          transacao.update(
            referenciaImportacao,

            {
              "revisao.observacao":
                solicitacao.observacao,
            },
          );
        }

        /* =================================================
           RESULTADO DA TRANSAÇÃO
        ================================================= */

        return {
          produtoId:
            referenciaProduto.id,

          fornecedorId,

          importacaoId:
            importacao.id,

          versaoImportacao:
            novaVersaoImportacao,
        };
      },
    );

  /* =======================================================
     5. CONFIRMAR PERSISTÊNCIA

     Obtém a data real de criação atribuída
     pelo Firestore.
  ======================================================= */

  const documentoCriado =
    await referenciaProduto.get();

  if (
    !documentoCriado.exists ||

    !documentoCriado.createTime
  ) {
    throw new ErroConfirmacaoImportacao(
      "ERRO_INTERNO",

      "Não foi possível consultar a confirmação do cadastro. Verifique o estado da importação antes de tentar novamente.",

      500,
    );
  }

  /* =======================================================
     6. RESPOSTA ADMINISTRATIVA
  ======================================================= */

  return {
    id:
      resultado.produtoId,

    sku,

    slug,

    status: "rascunho",

    versao: 1,

    criadoEm:
      documentoCriado.createTime
        .toDate()
        .toISOString(),

    importacaoId:
      resultado.importacaoId,

    fornecedorId:
      resultado.fornecedorId,

    versaoImportacao:
      resultado.versaoImportacao,
  };
}
