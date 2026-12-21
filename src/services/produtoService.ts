import {
  collection,
  getDocs,
  getDoc,
  doc,
  query,
  orderBy,
} from "firebase/firestore";

import {
  db,
  auth,
} from "../firebase";

import {
  requisitarApi,
} from "./apiService";

import type {
  NovoProduto,
  Produto,
  ProdutoCadastrado,
} from "../types/produto";

/* =========================================================
   INNIGER — SERVIÇO ADMINISTRATIVO DE PRODUTOS
========================================================= */

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const COLECAO_PRODUTOS = "produtos";

const ENDPOINT_CADASTRAR_PRODUTO =
  "cadastrarProduto";

/* =========================================================
   VERIFICAÇÃO ADMINISTRATIVA
========================================================= */

async function verificarAdmin() {
  await auth.authStateReady();

  const usuario = auth.currentUser;

  if (!usuario) {
    throw new Error(
      "Usuário não autenticado.",
    );
  }

  const token =
    await usuario.getIdTokenResult();

  if (token.claims.admin !== true) {
    throw new Error(
      "Acesso administrativo necessário.",
    );
  }

  if (token.claims.email_verified !== true) {
    throw new Error(
      "É necessário verificar o e-mail da conta administrativa.",
    );
  }

  return usuario;
}

/* =========================================================
   VALIDAR RESPOSTA DO CADASTRO
========================================================= */

function validarProdutoCadastrado(
  dados: unknown,
): dados is ProdutoCadastrado {
  if (
    typeof dados !== "object" ||
    dados === null ||
    Array.isArray(dados)
  ) {
    return false;
  }

  const produto =
    dados as Record<string, unknown>;

  return (
    typeof produto.id === "string" &&
    produto.id.trim().length > 0 &&

    typeof produto.sku === "string" &&
    produto.sku.trim().length > 0 &&

    typeof produto.slug === "string" &&
    produto.slug.trim().length > 0 &&

    produto.status === "rascunho" &&

    typeof produto.versao === "number" &&
    Number.isSafeInteger(produto.versao) &&
    produto.versao >= 1 &&

    typeof produto.criadoEm === "string" &&
    Number.isFinite(
      Date.parse(produto.criadoEm),
    )
  );
}

/* =========================================================
   CADASTRAR PRODUTO

   A gravação é realizada exclusivamente pelo backend.

   O servidor é responsável por:
   - Autenticação.
   - Autorização.
   - Validação dos dados.
   - Controle de duplicidade.
   - Definição dos campos administrativos.
   - Persistência do produto.
   - Registro de auditoria.
========================================================= */

export async function cadastrarProduto(
  produto: NovoProduto,
): Promise<ProdutoCadastrado> {
  await verificarAdmin();

  const resultado =
    await requisitarApi<ProdutoCadastrado>(
      ENDPOINT_CADASTRAR_PRODUTO,

      validarProdutoCadastrado,

      {
        metodo: "POST",

        dados: produto,

        exigirAutenticacao: true,

        exigirAppCheck: true,

        consumirTokenAppCheck: false,

        atualizarTokenAutenticacao: true,
      },
    );

  if (
    resultado.statusHttp !== 201 ||
    resultado.resposta === null
  ) {
    throw new Error(
      "O servidor retornou uma resposta inesperada durante o cadastro do produto.",
    );
  }

  return resultado.resposta.dados;
}

/* =========================================================
   LISTAR PRODUTOS

   Operação exclusivamente de leitura.

   O acesso também depende das regras de segurança
   configuradas no Firestore.
========================================================= */

export async function listarProdutos():
  Promise<Produto[]> {
  await verificarAdmin();

  const consulta = query(
    collection(
      db,
      COLECAO_PRODUTOS,
    ),

    orderBy(
      "criadoEm",
      "desc",
    ),
  );

  const resultado =
    await getDocs(consulta);

  return resultado.docs.map(
    (documento) => ({
      ...documento.data(),

      id: documento.id,
    }),
  ) as Produto[];
}

/* =========================================================
   BUSCAR PRODUTO PELO ID
========================================================= */

export async function buscarProduto(
  id: string,
): Promise<Produto | null> {
  await verificarAdmin();

  const identificador = id.trim();

  if (
    !identificador ||
    identificador.includes("/")
  ) {
    throw new Error(
      "Identificador de produto inválido.",
    );
  }

  const referencia = doc(
    db,

    COLECAO_PRODUTOS,

    identificador,
  );

  const documento =
    await getDoc(referencia);

  if (!documento.exists()) {
    return null;
  }

  return {
    ...documento.data(),

    id: documento.id,
  } as Produto;
}

/* =========================================================
   OPERAÇÕES ADMINISTRATIVAS FUTURAS

   As seguintes operações deverão ser implementadas
   por endpoints seguros no backend:

   - Atualizar produto.
   - Excluir produto.
   - Publicar produto.
   - Despublicar produto.
   - Alterar disponibilidade.
   - Alterar destaque.
   - Movimentar estoque.
   - Vincular imagens.
   - Vincular fornecedores.

   Não implementar gravações diretas no Firestore
   para essas operações.
========================================================= */