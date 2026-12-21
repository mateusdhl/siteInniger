import {
  FieldValue,
} from "firebase-admin/firestore";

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
} from "../types/produto";

import {
  validarNovoProduto,
  type ErroValidacaoProduto,
} from "../utils/validacaoProduto";

import {
  registrarAuditoriaEmTransacao,
} from "./auditoriaService";

/* =========================================================
   INNIGER - SERVIÇO ADMINISTRATIVO DE PRODUTOS
========================================================= */

/* =========================================================
   COLEÇÕES
========================================================= */

const COLECOES = Object.freeze({
  produtos: "produtos",

  reservasSku: "reservasSku",

  reservasSlug: "reservasSlug",

  administradores: "administradores",
});

/* =========================================================
   CÓDIGOS DE ERRO
========================================================= */

export type CodigoErroProduto =
  | "DADOS_INVALIDOS"
  | "ACESSO_NEGADO"
  | "PERMISSAO_INSUFICIENTE"
  | "PERMISSOES_DESATUALIZADAS"
  | "SKU_DUPLICADO"
  | "SLUG_DUPLICADO"
  | "ORIGEM_NAO_PERMITIDA"
  | "MIDIA_NAO_DISPONIVEL"
  | "ESTOQUE_INICIAL_NAO_PERMITIDO"
  | "ERRO_INTERNO";

/* =========================================================
   ERRO PERSONALIZADO
========================================================= */

export class ErroProduto extends Error {
  readonly codigo: CodigoErroProduto;

  readonly statusHttp: number;

  readonly detalhes: readonly ErroValidacaoProduto[];

  constructor(
    codigo: CodigoErroProduto,

    mensagem: string,

    statusHttp: number,

    detalhes: readonly ErroValidacaoProduto[] = [],
  ) {
    super(mensagem);

    this.name = "ErroProduto";

    this.codigo = codigo;

    this.statusHttp = statusHttp;

    this.detalhes = detalhes;
  }
}

/* =========================================================
   MODELO DE GRAVAÇÃO

   FieldValue permite utilizar timestamps gerados
   diretamente pelo servidor do Firestore.
========================================================= */

type ProdutoParaGravacao = Omit<
  Produto,
  "criadoEm" | "atualizadoEm"
> & {
  criadoEm: FieldValue;

  atualizadoEm: FieldValue;
};

/* =========================================================
   VALIDAR CONTEXTO ADMINISTRATIVO

   O contexto deve ser produzido pelos middlewares
   de autenticação e autorização do backend.

   Nunca deve ser recebido diretamente do cliente.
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
    throw new ErroProduto(
      "ACESSO_NEGADO",

      "Acesso administrativo não autorizado.",

      403,
    );
  }

  if (
    !usuario.permissoes.includes(
      PERMISSOES.PRODUTOS_CRIAR,
    )
  ) {
    throw new ErroProduto(
      "PERMISSAO_INSUFICIENTE",

      "Você não possui permissão para cadastrar produtos.",

      403,
    );
  }

  return usuario;
}

/* =========================================================
   NORMALIZAÇÃO DO SKU

   Evita duplicidade entre códigos que diferem
   somente por letras maiúsculas e minúsculas.
========================================================= */

function normalizarSku(sku: string): string {
  return sku.trim().toUpperCase();
}

/* =========================================================
   CADASTRAR PRODUTO

   Responsabilidades:

   - Validar o contexto administrativo;
   - Validar os dados recebidos;
   - Garantir a unicidade do SKU;
   - Garantir a unicidade do slug;
   - Criar um rascunho;
   - Registrar auditoria persistente;
   - Executar a gravação em transação.
========================================================= */

export async function cadastrarProduto(
  dadosRecebidos: unknown,

  contexto: ContextoAutenticacao,
): Promise<ProdutoCadastrado> {
  /* =======================================================
     1. AUTORIZAÇÃO
  ======================================================= */

  const administrador =
    obterAdministradorAutorizado(contexto);

  /* =======================================================
     2. VALIDAÇÃO DOS DADOS
  ======================================================= */

  const validacao =
    validarNovoProduto(dadosRecebidos);

  if (!validacao.sucesso) {
    throw new ErroProduto(
      "DADOS_INVALIDOS",

      "Os dados informados para o produto são inválidos.",

      400,

      validacao.erros,
    );
  }

  const dados = validacao.dados;

  /* =======================================================
     3. CONTROLE DA ORIGEM

     A importação será disponibilizada posteriormente
     por um serviço específico.

     Não permite que o cliente declare uma importação
     inexistente ou não autorizada.
  ======================================================= */

  if (
    dados.origem.tipo !== "manual" ||
    dados.origem.importacaoId !== null
  ) {
    throw new ErroProduto(
      "ORIGEM_NAO_PERMITIDA",

      "Neste momento, somente o cadastro manual está disponível.",

      400,
    );
  }

  /* =======================================================
     4. CONTROLE DE MÍDIAS

     As mídias deverão ser verificadas pelo serviço
     responsável pelo armazenamento.

     Não aceita referências arbitrárias enviadas
     pelo frontend.
  ======================================================= */

  if (dados.midiaIds.length > 0) {
    throw new ErroProduto(
      "MIDIA_NAO_DISPONIVEL",

      "O gerenciamento de mídias ainda não está disponível.",

      400,
    );
  }

  /* =======================================================
     5. CONTROLE DO ESTOQUE INICIAL

     O estoque deverá ser movimentado por um serviço
     específico, com histórico e auditoria.

     Impede a criação de estoque sem movimentação.
  ======================================================= */

  if (dados.estoque.quantidadeFisica !== 0) {
    throw new ErroProduto(
      "ESTOQUE_INICIAL_NAO_PERMITIDO",

      "O estoque inicial deverá ser registrado por uma movimentação de estoque.",

      400,
    );
  }

  /* =======================================================
     6. NORMALIZAÇÃO DOS IDENTIFICADORES
  ======================================================= */

  const sku = normalizarSku(
    dados.identificacao.sku,
  );

  const slug =
    dados.identificacao.slug.trim();

  /* =======================================================
     7. REFERÊNCIAS DO FIRESTORE
  ======================================================= */

  const referenciaProduto = adminDb
    .collection(COLECOES.produtos)
    .doc();

  const referenciaSku = adminDb
    .collection(COLECOES.reservasSku)
    .doc(sku);

  const referenciaSlug = adminDb
    .collection(COLECOES.reservasSlug)
    .doc(slug);

  const referenciaAdministrador = adminDb
    .collection(COLECOES.administradores)
    .doc(administrador.uid);

  /* =======================================================
     8. CONSTRUÇÃO DO PRODUTO

     Os campos administrativos são definidos
     exclusivamente pelo backend.
  ======================================================= */

  const produto: ProdutoParaGravacao = {
    id: referenciaProduto.id,

    versaoSchema: VERSAO_SCHEMA_PRODUTO,

    versao: 1,

    tipo: dados.tipo,

    status: "rascunho",

    identificacao: {
      ...dados.identificacao,

      sku,

      slug,
    },

    classificacao: dados.classificacao,

    descricao: dados.descricao,

    fichaTecnica: dados.fichaTecnica,

    logistica: dados.logistica,

    precificacao: dados.precificacao,

    estoque: {
      ...dados.estoque,

      quantidadeReservada: 0,
    },

    midias: [],

    opcoesVariacao: dados.opcoesVariacao,

    seo: dados.seo,

    origem: {
      tipo: "manual",

      importacaoId: null,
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

    criadoPor: administrador.uid,

    atualizadoPor: administrador.uid,

    publicadoPor: null,

    arquivadoPor: null,

    criadoEm: FieldValue.serverTimestamp(),

    atualizadoEm: FieldValue.serverTimestamp(),

    publicadoEm: null,

    arquivadoEm: null,
  };

  /* =======================================================
     9. TRANSAÇÃO

     O produto, as reservas de identificadores e
     a auditoria são gravados atomicamente.
  ======================================================= */

  await adminDb.runTransaction(
    async (transacao) => {
      /* ===================================================
         LEITURAS

         Todas as leituras devem ocorrer antes
         das operações de gravação.
      =================================================== */

      const [
        documentoAdministrador,

        documentoSku,

        documentoSlug,
      ] = await transacao.getAll(
        referenciaAdministrador,

        referenciaSku,

        referenciaSlug,
      );

      /* ===================================================
         VALIDAR ESTADO ADMINISTRATIVO ATUAL

         Protege contra alterações concorrentes
         nas permissões registradas no Firestore.
      =================================================== */

      const registroAdministrador =
        documentoAdministrador.data();

      if (
        !documentoAdministrador.exists ||
        !registroAdministrador ||
        registroAdministrador.uid !== administrador.uid ||
        registroAdministrador.status !== "ativo" ||
        registroAdministrador.cargo !== administrador.cargo
      ) {
        throw new ErroProduto(
          "ACESSO_NEGADO",

          "A conta administrativa não está autorizada.",

          403,
        );
      }

      if (
        registroAdministrador.versaoPermissoes !==
        administrador.versaoPermissoes
      ) {
        throw new ErroProduto(
          "PERMISSOES_DESATUALIZADAS",

          "As permissões administrativas foram atualizadas. Autentique-se novamente.",

          403,
        );
      }

      if (
        !Array.isArray(
          registroAdministrador.permissoes,
        ) ||
        !registroAdministrador.permissoes.includes(
          PERMISSOES.PRODUTOS_CRIAR,
        )
      ) {
        throw new ErroProduto(
          "PERMISSAO_INSUFICIENTE",

          "A conta não possui permissão para cadastrar produtos.",

          403,
        );
      }

      /* ===================================================
         VERIFICAR DUPLICIDADE DO SKU
      =================================================== */

      if (documentoSku.exists) {
        throw new ErroProduto(
          "SKU_DUPLICADO",

          "Já existe um produto utilizando este SKU.",

          409,
        );
      }

      /* ===================================================
         VERIFICAR DUPLICIDADE DO SLUG
      =================================================== */

      if (documentoSlug.exists) {
        throw new ErroProduto(
          "SLUG_DUPLICADO",

          "Já existe um produto utilizando este slug.",

          409,
        );
      }

      /* ===================================================
         RESERVAR SKU
      =================================================== */

      transacao.create(
        referenciaSku,

        {
          sku,

          produtoId: referenciaProduto.id,

          criadoEm: FieldValue.serverTimestamp(),
        },
      );

      /* ===================================================
         RESERVAR SLUG
      =================================================== */

      transacao.create(
        referenciaSlug,

        {
          slug,

          produtoId: referenciaProduto.id,

          criadoEm: FieldValue.serverTimestamp(),
        },
      );

      /* ===================================================
         CRIAR PRODUTO
      =================================================== */

      transacao.create(
        referenciaProduto,

        produto,
      );

      /* ===================================================
         REGISTRAR AUDITORIA PERSISTENTE

         A auditoria participa da mesma transação.

         Se a auditoria falhar, o produto também
         não será cadastrado.
      =================================================== */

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
            "Produto cadastrado como rascunho.",

          ator: {
            uid: administrador.uid,

            perfil: "administrador",
          },

          contexto: contexto.auditoria,

          entidade: {
            tipo: "produto",

            id: referenciaProduto.id,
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
              "opcoesVariacao",
              "seo",
              "status",
            ],

            depois: {
              sku,

              slug,

              tipo: produto.tipo,

              status: produto.status,

              versao: produto.versao,
            },
          },
        },
      );
    },
  );

  /* =======================================================
     10. OBTER DATA REAL DA GRAVAÇÃO

     Utiliza a data de criação atribuída pelo
     servidor, e não o relógio do cliente.
  ======================================================= */

  const documentoCriado =
    await referenciaProduto.get();

  if (
    !documentoCriado.exists ||
    !documentoCriado.createTime
  ) {
    throw new ErroProduto(
      "ERRO_INTERNO",

      "Não foi possível confirmar o cadastro do produto.",

      500,
    );
  }

  /* =======================================================
     11. RESPOSTA ADMINISTRATIVA

     Retorna somente os dados necessários para
     confirmar o cadastro realizado.
  ======================================================= */

  return {
    id: referenciaProduto.id,

    sku,

    slug,

    status: "rascunho",

    versao: 1,

    criadoEm: documentoCriado.createTime
      .toDate()
      .toISOString(),
  };
}