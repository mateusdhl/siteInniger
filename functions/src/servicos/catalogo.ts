import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "../config/firebaseAdmin";
import { estoqueDisponivel, precoEfetivo, produtoDisponivel } from "../dominio/precos";
import { termosBusca } from "../dominio/texto";
import type { EntradaIndiceCatalogo, ProdutoLoja } from "../types/loja";

/* =========================================================
   PROJEÇÃO PÚBLICA DO CATÁLOGO

   - `produtos/{id}`: documento interno (custos, fornecedor,
     estoque exato). Nunca lido pelo navegador do cliente.
   - `catalogo/{id}`: somente o que a loja exibe.
   - `catalogoIndice/{parte}`: entradas compactas de todos os
     produtos publicados (até ~1.500 por documento). A loja
     lista, filtra, ordena e busca com 1 leitura por visita.
   - `publico/vitrine`: categorias, banners e dados da loja.
========================================================= */

const ITENS_POR_PARTE = 1500;
const LIMITE_ESTOQUE_BAIXO_EXIBIDO = 5;

/** Todas as categorias do produto + ancestrais (para filtrar por categoria-mãe). */
async function expandirCategorias(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const resultado = new Set(ids);
  const docs = await adminDb.getAll(...ids.map((id) => adminDb.collection("categorias").doc(id)));
  for (const doc of docs) {
    const pai = doc.data()?.paiId as string | null | undefined;
    if (pai) resultado.add(pai);
  }
  return [...resultado];
}

export function montarDocumentoCatalogo(id: string, produto: ProdutoLoja, categorias: string[], agora = Date.now()) {
  const preco = precoEfetivo(produto, null, agora);
  const variacoes = produto.variacoes.filter((v) => v.ativo).map((v) => {
    const pv = precoEfetivo(produto, v, agora);
    const qtd = estoqueDisponivel(v.estoque);
    return {
      id: v.id,
      nome: v.nome,
      atributos: v.atributos,
      precoCentavos: pv.precoCentavos,
      precoOriginalCentavos: pv.precoOriginalCentavos,
      disponivel: qtd > 0,
      ultimasUnidades: v.estoque.controlar && qtd > 0 && qtd <= LIMITE_ESTOQUE_BAIXO_EXIBIDO ? qtd : null,
    };
  });
  const precoMin = variacoes.length > 0 ? Math.min(...variacoes.map((v) => v.precoCentavos)) : preco.precoCentavos;
  const qtdSimples = estoqueDisponivel(produto.estoque);
  return {
    publicado: true,
    nome: produto.nome,
    slug: produto.slug,
    sku: produto.sku,
    marca: produto.marca,
    categoriaIds: categorias,
    tags: produto.tags,
    descricaoCurta: produto.descricaoCurta,
    descricaoCompleta: produto.descricaoCompleta,
    caracteristicas: produto.caracteristicas,
    beneficios: produto.beneficios,
    modoDeUso: produto.modoDeUso,
    composicao: produto.composicao,
    precaucoes: produto.precaucoes,
    precoCentavos: precoMin,
    precoOriginalCentavos: variacoes.length > 0 ? (variacoes.find((v) => v.precoCentavos === precoMin)?.precoOriginalCentavos ?? null) : preco.precoOriginalCentavos,
    opcoes: produto.opcoes,
    variacoes,
    imagens: produto.imagens.slice().sort((a, b) => a.ordem - b.ordem).map((i) => ({ url: i.url, alt: i.alt })),
    // Produtos antigos podem não ter o campo videos.
    videos: (produto.videos ?? []).slice().sort((a, b) => a.ordem - b.ordem).map((v) =>
      v.tipo === "youtube" ? { tipo: "youtube" as const, youtubeId: v.youtubeId } : { tipo: "arquivo" as const, url: v.url },
    ),
    disponivel: produtoDisponivel(produto),
    ultimasUnidades: variacoes.length === 0 && produto.estoque.controlar && qtdSimples > 0 && qtdSimples <= LIMITE_ESTOQUE_BAIXO_EXIBIDO ? qtdSimples : null,
    dimensoes: produto.dimensoes,
    destaque: produto.destaque,
    novidade: produto.novidade,
    vendas: produto.vendas,
    avaliacaoMedia: produto.avaliacaoMedia,
    totalAvaliacoes: produto.totalAvaliacoes,
    seoTitulo: produto.seoTitulo,
    seoDescricao: produto.seoDescricao,
    criadoEm: produto.criadoEm,
    atualizadoEm: Timestamp.now(),
  };
}

export function montarEntradaIndice(id: string, doc: ReturnType<typeof montarDocumentoCatalogo>, produto: ProdutoLoja): EntradaIndiceCatalogo {
  return {
    id,
    s: doc.slug,
    n: doc.nome,
    m: doc.marca,
    c: doc.categoriaIds,
    p: doc.precoCentavos,
    po: doc.precoOriginalCentavos,
    i: doc.imagens[0]?.url ?? null,
    d: doc.disponivel,
    dq: doc.destaque,
    nv: doc.novidade,
    v: doc.vendas,
    a: doc.avaliacaoMedia,
    t: termosBusca(produto.nome, produto.marca, produto.tags.join(" "), produto.sku, produto.descricaoCurta),
    cr: produto.criadoEm?.toMillis?.() ?? Date.now(),
  };
}

/** Insere/atualiza/remove a entrada do produto no índice. */
async function atualizarIndice(id: string, entrada: EntradaIndiceCatalogo | null): Promise<void> {
  const colecao = adminDb.collection("catalogoIndice");
  await adminDb.runTransaction(async (t) => {
    const partes = await t.get(colecao);
    let parteAtual = partes.docs.find((d) => (d.data().itens ?? {})[id] !== undefined);
    if (!entrada) {
      if (parteAtual) t.update(parteAtual.ref, { [`itens.${id}`]: FieldValue.delete(), atualizadoEm: FieldValue.serverTimestamp() });
      return;
    }
    if (!parteAtual) {
      parteAtual = partes.docs.find((d) => Object.keys(d.data().itens ?? {}).length < ITENS_POR_PARTE);
    }
    if (parteAtual) {
      t.update(parteAtual.ref, { [`itens.${id}`]: entrada, atualizadoEm: FieldValue.serverTimestamp() });
    } else {
      t.set(colecao.doc(`parte-${partes.size}`), { itens: { [id]: entrada }, atualizadoEm: FieldValue.serverTimestamp() });
    }
  });
}

/**
 * Sincroniza `catalogo/{id}` e o índice a partir de `produtos/{id}`.
 * Chamado após qualquer alteração que afete a vitrine.
 */
export async function sincronizarProdutoPublico(id: string): Promise<void> {
  const doc = await adminDb.collection("produtos").doc(id).get();
  const produto = doc.exists ? (doc.data() as ProdutoLoja) : null;
  const refPublica = adminDb.collection("catalogo").doc(id);
  if (!produto || produto.status !== "publicado" || produto.versaoSchema !== 2) {
    await refPublica.delete();
    await atualizarIndice(id, null);
    return;
  }
  const categorias = await expandirCategorias(produto.categoriaIds);
  const publico = montarDocumentoCatalogo(id, produto, categorias);
  await refPublica.set(publico);
  await atualizarIndice(id, montarEntradaIndice(id, publico, produto));
}

/** Reconstrói todo o índice (rotina diária e botão no painel). */
export async function reconstruirIndiceCatalogo(): Promise<number> {
  const produtos = await adminDb.collection("produtos").where("status", "==", "publicado").get();
  const entradas: EntradaIndiceCatalogo[] = [];
  const lote = adminDb.bulkWriter();
  for (const doc of produtos.docs) {
    const produto = doc.data() as ProdutoLoja;
    if (produto.versaoSchema !== 2) continue;
    const categorias = await expandirCategorias(produto.categoriaIds);
    const publico = montarDocumentoCatalogo(doc.id, produto, categorias);
    void lote.set(adminDb.collection("catalogo").doc(doc.id), publico);
    entradas.push(montarEntradaIndice(doc.id, publico, produto));
  }
  const existentes = await adminDb.collection("catalogoIndice").get();
  existentes.docs.forEach((d) => void lote.delete(d.ref));
  await lote.flush();
  for (let i = 0; i * ITENS_POR_PARTE < Math.max(entradas.length, 1); i++) {
    const fatia = entradas.slice(i * ITENS_POR_PARTE, (i + 1) * ITENS_POR_PARTE);
    void lote.set(adminDb.collection("catalogoIndice").doc(`parte-${i}`), {
      itens: Object.fromEntries(fatia.map((e) => [e.id, e])),
      atualizadoEm: FieldValue.serverTimestamp(),
    });
  }
  await lote.close();
  return entradas.length;
}

/* =========================================================
   VITRINE: categorias ativas, banners vigentes, dados da loja
========================================================= */

export async function reconstruirVitrine(): Promise<void> {
  const [categorias, banners, configDoc] = await Promise.all([
    adminDb.collection("categorias").where("ativa", "==", true).get(),
    adminDb.collection("banners").where("ativo", "==", true).get(),
    adminDb.collection("configuracoes").doc("loja").get(),
  ]);
  const config = configDoc.data() ?? {};
  const agora = Date.now();
  await adminDb.collection("publico").doc("vitrine").set({
    categorias: categorias.docs.map((d) => {
      const c = d.data();
      return { id: d.id, nome: c.nome, slug: c.slug, descricao: c.descricao ?? "", paiId: c.paiId ?? null, imagemUrl: c.imagemUrl ?? null, ordem: c.ordem ?? 0, seoTitulo: c.seoTitulo ?? null, seoDescricao: c.seoDescricao ?? null };
    }).sort((a, b) => a.ordem - b.ordem),
    banners: banners.docs.map((d) => ({ id: d.id, ...d.data() }))
      .filter((b) => {
        const banner = b as { inicio?: Timestamp | null; fim?: Timestamp | null };
        return (!banner.inicio || banner.inicio.toMillis() <= agora) && (!banner.fim || banner.fim.toMillis() >= agora);
      })
      .map((b) => {
        const banner = b as unknown as Record<string, unknown>;
        return { id: banner.id, titulo: banner.titulo ?? "", subtitulo: banner.subtitulo ?? "", imagemUrl: banner.imagemUrl ?? null, imagemMobileUrl: banner.imagemMobileUrl ?? null, link: banner.link ?? null, textoBotao: banner.textoBotao ?? null, posicao: banner.posicao ?? "hero", ordem: banner.ordem ?? 0 };
      })
      .sort((a, b) => Number(a.ordem) - Number(b.ordem)),
    loja: {
      nome: config.loja?.nome ?? "Inniger",
      emailAtendimento: config.loja?.emailAtendimento ?? null,
      whatsapp: config.loja?.whatsapp ?? null,
      instagram: config.loja?.instagram ?? null,
      cnpj: config.loja?.cnpj ?? null,
      razaoSocial: config.loja?.razaoSocial ?? null,
      endereco: config.loja?.endereco ?? null,
      textoAvisoTopo: config.loja?.textoAvisoTopo ?? "Embalagem 100% discreta em todos os pedidos",
    },
    frete: {
      freteGratisAcimaCentavos: config.frete?.freteGratisAcimaCentavos ?? null,
      retirada: Boolean(config.frete?.retirada?.ativo),
    },
    pedidoMinimoCentavos: config.pedidoMinimoCentavos ?? 0,
    permitirCompraVisitante: config.permitirCompraVisitante ?? true,
    atualizadoEm: FieldValue.serverTimestamp(),
  });
}
