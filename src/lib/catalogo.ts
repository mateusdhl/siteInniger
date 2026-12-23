import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { normalizar } from "./formato";

/* =========================================================
   CATÁLOGO PÚBLICO
   - catalogoIndice: entradas compactas de todos os produtos
     publicados (1 leitura por parte, cache de 5 min)
   - catalogo/{id}: página do produto
   - publico/vitrine: categorias, banners, dados da loja
========================================================= */

export interface EntradaIndice {
  id: string; s: string; n: string; m: string | null; c: string[]; p: number; po: number | null;
  i: string | null; d: boolean; dq: boolean; nv: boolean; v: number; a: number | null; t: string[]; cr: number;
}

export interface Categoria {
  id: string; nome: string; slug: string; descricao: string; paiId: string | null; imagemUrl: string | null;
  ordem: number; seoTitulo: string | null; seoDescricao: string | null;
}

export interface Banner {
  id: string; titulo: string; subtitulo: string; imagemUrl: string | null; imagemMobileUrl: string | null;
  link: string | null; textoBotao: string | null; posicao: "hero" | "faixa" | "promocional"; ordem: number;
}

export interface Vitrine {
  categorias: Categoria[];
  banners: Banner[];
  loja: {
    nome: string; emailAtendimento: string | null; whatsapp: string | null; instagram: string | null;
    cnpj: string | null; razaoSocial: string | null; endereco: string | null; textoAvisoTopo: string | null;
  };
  frete: { freteGratisAcimaCentavos: number | null; retirada: boolean };
  pedidoMinimoCentavos: number;
  permitirCompraVisitante: boolean;
}

export interface VariacaoPublica {
  id: string; nome: string; atributos: Record<string, string>; precoCentavos: number;
  precoOriginalCentavos: number | null; disponivel: boolean; ultimasUnidades: number | null;
}

export type VideoPublico = { tipo: "youtube"; youtubeId: string } | { tipo: "arquivo"; url: string };

export interface ProdutoPublico {
  id: string; nome: string; slug: string; sku: string; marca: string | null; categoriaIds: string[]; tags: string[];
  descricaoCurta: string; descricaoCompleta: string; caracteristicas: string[]; beneficios: string[];
  modoDeUso: string | null; composicao: string | null; precaucoes: string[];
  precoCentavos: number; precoOriginalCentavos: number | null; opcoes: string[]; variacoes: VariacaoPublica[];
  imagens: { url: string; alt: string }[]; videos: VideoPublico[]; disponivel: boolean; ultimasUnidades: number | null;
  destaque: boolean; novidade: boolean; avaliacaoMedia: number | null; totalAvaliacoes: number;
  seoTitulo: string | null; seoDescricao: string | null;
}

const VITRINE_VAZIA: Vitrine = {
  categorias: [], banners: [],
  loja: { nome: "Inniger", emailAtendimento: null, whatsapp: null, instagram: null, cnpj: null, razaoSocial: null, endereco: null, textoAvisoTopo: "Embalagem 100% discreta em todos os pedidos" },
  frete: { freteGratisAcimaCentavos: null, retirada: false },
  pedidoMinimoCentavos: 0, permitirCompraVisitante: true,
};

const TTL = 5 * 60_000;

function lerCache<T>(chave: string): T | null {
  try {
    const bruto = sessionStorage.getItem(chave);
    if (!bruto) return null;
    const { em, valor } = JSON.parse(bruto) as { em: number; valor: T };
    return Date.now() - em < TTL ? valor : null;
  } catch { return null; }
}

function gravarCache(chave: string, valor: unknown): void {
  try { sessionStorage.setItem(chave, JSON.stringify({ em: Date.now(), valor })); } catch { /* armazenamento cheio ou bloqueado */ }
}

export async function carregarVitrine(forcar = false): Promise<Vitrine> {
  const cache = forcar ? null : lerCache<Vitrine>("inniger:vitrine");
  if (cache) return cache;
  const snap = await getDoc(doc(db, "publico", "vitrine"));
  const dados = snap.exists() ? ({ ...VITRINE_VAZIA, ...(snap.data() as Partial<Vitrine>) }) : VITRINE_VAZIA;
  const limpo: Vitrine = JSON.parse(JSON.stringify({ ...dados, atualizadoEm: undefined }));
  gravarCache("inniger:vitrine", limpo);
  return limpo;
}

export async function carregarIndice(forcar = false): Promise<EntradaIndice[]> {
  const cache = forcar ? null : lerCache<EntradaIndice[]>("inniger:indice");
  if (cache) return cache;
  const snap = await getDocs(collection(db, "catalogoIndice"));
  const entradas = snap.docs.flatMap((d) => Object.values((d.data().itens ?? {}) as Record<string, EntradaIndice>));
  gravarCache("inniger:indice", entradas);
  return entradas;
}

export async function carregarProduto(id: string): Promise<ProdutoPublico | null> {
  const snap = await getDoc(doc(db, "catalogo", id));
  if (!snap.exists()) return null;
  const dados = snap.data() as Omit<ProdutoPublico, "id">;
  // Produtos publicados antes dos vídeos existirem não têm o campo.
  return { id: snap.id, ...dados, videos: dados.videos ?? [] };
}

export type Ordenacao = "relevancia" | "mais_vendidos" | "menor_preco" | "maior_preco" | "novidades" | "nome";

export interface FiltrosCatalogo {
  busca?: string;
  categoriaId?: string | null;
  marcas?: string[];
  precoMin?: number | null;
  precoMax?: number | null;
  somenteDisponiveis?: boolean;
  somentePromocao?: boolean;
  ordenacao?: Ordenacao;
}

export function filtrarCatalogo(entradas: EntradaIndice[], f: FiltrosCatalogo): EntradaIndice[] {
  const termos = f.busca ? normalizar(f.busca).split(/\s+/).filter((t) => t.length > 1) : [];
  let lista = entradas.filter((e) => {
    if (f.categoriaId && !e.c.includes(f.categoriaId)) return false;
    if (f.marcas?.length && (!e.m || !f.marcas.includes(e.m))) return false;
    if (f.precoMin != null && e.p < f.precoMin) return false;
    if (f.precoMax != null && e.p > f.precoMax) return false;
    if (f.somenteDisponiveis && !e.d) return false;
    if (f.somentePromocao && !e.po) return false;
    if (termos.length) {
      const nome = normalizar(e.n);
      return termos.every((t) => nome.includes(t) || e.t.some((x) => x.startsWith(t)));
    }
    return true;
  });
  const pontuar = (e: EntradaIndice) => (e.d ? 1000 : 0) + (e.dq ? 100 : 0) + Math.min(e.v, 99);
  const ordenadores: Record<Ordenacao, (a: EntradaIndice, b: EntradaIndice) => number> = {
    relevancia: (a, b) => pontuar(b) - pontuar(a),
    mais_vendidos: (a, b) => b.v - a.v,
    menor_preco: (a, b) => a.p - b.p,
    maior_preco: (a, b) => b.p - a.p,
    novidades: (a, b) => b.cr - a.cr,
    nome: (a, b) => a.n.localeCompare(b.n, "pt-BR"),
  };
  lista = lista.slice().sort(ordenadores[f.ordenacao ?? "relevancia"]);
  // Indisponíveis sempre ao final (exceto ordenação por nome).
  if (f.ordenacao !== "nome") lista.sort((a, b) => Number(b.d) - Number(a.d));
  return lista;
}

export function relacionados(entradas: EntradaIndice[], produto: { id: string; categoriaIds: string[] }, limite = 4): EntradaIndice[] {
  return entradas
    .filter((e) => e.id !== produto.id && e.d)
    .map((e) => ({ e, comuns: e.c.filter((c) => produto.categoriaIds.includes(c)).length }))
    .filter((x) => x.comuns > 0)
    .sort((a, b) => b.comuns - a.comuns || b.e.v - a.e.v)
    .slice(0, limite)
    .map((x) => x.e);
}
