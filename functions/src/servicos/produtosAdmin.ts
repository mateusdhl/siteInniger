import { createHash, randomUUID } from "node:crypto";
import { extrairSlugMiess } from "./conferenciaSite";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { adminDb, adminStorage } from "../config/firebaseAdmin";
import { emEmulador } from "../config/ambiente";
import { falhar } from "../nucleo/api";
import { gerarSlug } from "../dominio/texto";
import { CODIGO_CATEGORIA_PADRAO, codigoCategoriaValido, escolherCategoriaParaSku, gerarSkuVariacao } from "../dominio/sku";
import { registrarContadorSku, reservarSkuAutomatico, type SkuReservado } from "./skuAutomatico";
import { validarDestinoUrl } from "../utils/validacaoUrl";
import type { ProdutoLoja, VariacaoLoja, VideoProduto } from "../types/loja";
import { extrairIdYoutube, LIMITE_VIDEO_BYTES, MAXIMO_VIDEOS_POR_PRODUTO, tipoVideoPermitido } from "../dominio/midia";
import { sincronizarProdutoPublico } from "./catalogo";
import { aplicarAjustes, calcularAlertaEstoque, type AjusteEstoque } from "./estoque";

/* =========================================================
   PRODUTOS - OPERAÇÕES ADMINISTRATIVAS
========================================================= */

const texto = (max: number) => z.string().trim().max(max);
const centavos = z.number().int().min(0).max(100_000_000);
const textoOuNulo = (max: number) => z.string().trim().max(max).nullable().transform((v) => (v ? v : null));

export const esquemaVariacao = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/).optional(),
  gtin: z.string().regex(/^\d{8,14}$/).nullable().default(null),
  nome: texto(80).min(1),
  atributos: z.record(z.string().max(40), z.string().max(60)).default({}),
  precoCentavos: centavos.nullable().default(null),
  precoPromocionalCentavos: centavos.nullable().default(null),
  custoCentavos: centavos.nullable().default(null),
  estoqueMinimo: z.number().int().min(0).max(100000).default(0),
  controlarEstoque: z.boolean().default(true),
  pesoGramas: z.number().int().min(1).max(50000).nullable().default(null),
  ativo: z.boolean().default(true),
});

export const esquemaImagem = z.object({
  id: z.string().max(60).optional(),
  url: z.string().url().max(2000),
  caminhoStorage: z.string().max(500).nullable().default(null),
  alt: texto(160).default(""),
});

/* Vídeo por link (YouTube) ou arquivo já enviado ao Storage pelo painel. */
export const esquemaVideo = z.discriminatedUnion("tipo", [
  z.object({
    id: z.string().max(60).optional(),
    tipo: z.literal("youtube"),
    url: z.string().trim().max(500),
  }),
  z.object({
    id: z.string().max(60).optional(),
    tipo: z.literal("arquivo"),
    url: z.string().url().max(2000),
    caminhoStorage: z.string().max(500),
  }),
]);

export const esquemaProduto = z.object({
  nome: texto(140).min(3),
  slug: z.string().trim().max(90).regex(/^[a-z0-9-]*$/).optional(),
  gtin: z.string().regex(/^\d{8,14}$/).nullable().default(null),
  linkOrigem: z.string().trim().max(500).nullable().default(null),
  marca: textoOuNulo(80).default(null),
  fabricante: textoOuNulo(80).default(null),
  fornecedorId: z.string().max(128).nullable().default(null),
  categoriaIds: z.array(z.string().max(128)).max(10).default([]),
  tags: z.array(texto(40)).max(30).default([]),
  descricaoCurta: texto(320).default(""),
  descricaoCompleta: texto(12000).default(""),
  caracteristicas: z.array(texto(200)).max(40).default([]),
  beneficios: z.array(texto(200)).max(20).default([]),
  modoDeUso: textoOuNulo(3000).default(null),
  composicao: textoOuNulo(2000).default(null),
  precaucoes: z.array(texto(300)).max(20).default([]),
  precoCentavos: centavos.min(1),
  precoPromocionalCentavos: centavos.nullable().default(null),
  promocaoInicio: z.string().datetime().nullable().default(null),
  promocaoFim: z.string().datetime().nullable().default(null),
  custoCentavos: centavos.nullable().default(null),
  controlarEstoque: z.boolean().default(true),
  estoqueMinimo: z.number().int().min(0).max(100000).default(0),
  opcoes: z.array(texto(40)).max(3).default([]),
  variacoes: z.array(esquemaVariacao).max(100).default([]),
  imagens: z.array(esquemaImagem).max(15).default([]),
  videos: z.array(esquemaVideo).max(MAXIMO_VIDEOS_POR_PRODUTO).default([]),
  dimensoes: z.object({
    pesoGramas: z.number().int().min(1).max(50000),
    alturaCm: z.number().min(1).max(200),
    larguraCm: z.number().min(1).max(200),
    comprimentoCm: z.number().min(1).max(200),
  }),
  seoTitulo: textoOuNulo(70).default(null),
  seoDescricao: textoOuNulo(170).default(null),
  classificacaoAdulta: z.boolean().default(true),
  destaque: z.boolean().default(false),
  novidade: z.boolean().default(false),
}).superRefine((p, ctx) => {
  if (p.precoPromocionalCentavos !== null && p.precoPromocionalCentavos >= p.precoCentavos) {
    ctx.addIssue({ code: "custom", path: ["precoPromocionalCentavos"], message: "O preço promocional deve ser menor que o preço de venda." });
  }
  if (p.promocaoInicio && p.promocaoFim && p.promocaoInicio > p.promocaoFim) {
    ctx.addIssue({ code: "custom", path: ["promocaoFim"], message: "Fim da promoção anterior ao início." });
  }
});

export type EntradaProduto = z.infer<typeof esquemaProduto>;

/* =========================================================
   CÓPIA DE IMAGENS EXTERNAS PARA O STORAGE
   Evita dependência do site do fornecedor (hotlink).
   Proteção SSRF: somente HTTPS, domínio validado, IP
   público, sem redirecionamento, tipo e tamanho limitados.
========================================================= */

const TIPOS_IMAGEM: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
const TAMANHO_MAXIMO_IMAGEM = 5 * 1024 * 1024;

function urlDoNossoStorage(url: string): boolean {
  const bucket = adminStorage.bucket().name;
  return url.includes(`/b/${bucket}/o/`) || url.includes(`/${bucket}/`) || url.startsWith("/");
}

export async function copiarImagemExterna(url: string, produtoId: string): Promise<{ url: string; caminhoStorage: string }> {
  const destino = await validarDestinoUrl(url, { dominiosPermitidos: [new URL(url).hostname] });
  if (!destino.sucesso) throw new Error(`URL de imagem recusada: ${destino.codigo}`);
  const controlador = new AbortController();
  const timer = setTimeout(() => controlador.abort(), 10_000);
  try {
    const resposta = await fetch(url, { redirect: "error", signal: controlador.signal, headers: { "Accept": "image/avif,image/webp,image/png,image/jpeg" } });
    const tipo = (resposta.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const extensao = TIPOS_IMAGEM[tipo];
    if (!resposta.ok || !extensao) throw new Error("Resposta não é uma imagem suportada");
    const tamanho = Number(resposta.headers.get("content-length") ?? 0);
    if (tamanho > TAMANHO_MAXIMO_IMAGEM) throw new Error("Imagem acima de 5 MB");
    const buffer = Buffer.from(await resposta.arrayBuffer());
    if (buffer.byteLength > TAMANHO_MAXIMO_IMAGEM) throw new Error("Imagem acima de 5 MB");
    const hash = createHash("sha256").update(buffer).digest("hex").slice(0, 16);
    const caminho = `produtos/${produtoId}/${hash}.${extensao}`;
    const token = randomUUID();
    const bucket = adminStorage.bucket();
    await bucket.file(caminho).save(buffer, {
      contentType: tipo,
      resumable: false,
      metadata: { cacheControl: "public, max-age=31536000, immutable", metadata: { firebaseStorageDownloadTokens: token } },
    });
    const base = emEmulador()
      ? `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST ?? "127.0.0.1:9199"}`
      : "https://firebasestorage.googleapis.com";
    return { url: `${base}/v0/b/${bucket.name}/o/${encodeURIComponent(caminho)}?alt=media&token=${token}`, caminhoStorage: caminho };
  } finally {
    clearTimeout(timer);
  }
}

/* =========================================================
   CONVERSÃO DE RASCUNHOS IMPORTADOS (esquema v1 → v2)
========================================================= */

type Legado = Record<string, unknown> & {
  identificacao?: { nome?: string; slug?: string; sku?: string; gtin?: string | null; marca?: string | null; fabricante?: string | null };
  classificacao?: { categoriaId?: string | null; subcategoriaId?: string | null; tags?: string[] };
  descricao?: { curta?: string; completa?: string; beneficios?: string[]; caracteristicas?: string[]; modoDeUso?: string | null; composicao?: string | null; precaucoes?: string[] };
  precificacao?: { custoAquisicaoCentavos?: number | null; precoVendaCentavos?: number | null; precoPromocionalCentavos?: number | null };
  estoque?: { controlarEstoque?: boolean; quantidadeFisica?: number; quantidadeMinima?: number };
  logistica?: { embalagem?: { pesoGramas?: number | null; alturaMilimetros?: number | null; larguraMilimetros?: number | null; comprimentoMilimetros?: number | null }; produto?: { pesoGramas?: number | null } };
  midias?: { id?: string; urlPublica?: string | null; urlOrigem?: string | null; descricaoAlternativa?: string; ordem?: number }[];
  seo?: { titulo?: string | null; descricao?: string | null };
  fornecedorId?: string | null;
  origem?: { tipo?: string; importacaoId?: string | null };
};

/** Converte um documento legado em dados de formulário (para revisão no painel). */
export function converterLegadoParaFormulario(dados: Legado): Partial<EntradaProduto> & { estoqueInicial: number } {
  const emb = dados.logistica?.embalagem ?? {};
  const mmParaCm = (v: number | null | undefined) => (v ? Math.max(1, Math.round(v / 10)) : 10);
  return {
    nome: dados.identificacao?.nome ?? "",
    slug: dados.identificacao?.slug ?? undefined,
    gtin: dados.identificacao?.gtin ?? null,
    marca: dados.identificacao?.marca ?? null,
    fabricante: dados.identificacao?.fabricante ?? null,
    fornecedorId: (dados.fornecedorId as string | null) ?? null,
    categoriaIds: [dados.classificacao?.categoriaId, dados.classificacao?.subcategoriaId].filter((v): v is string => Boolean(v)),
    tags: dados.classificacao?.tags ?? [],
    descricaoCurta: dados.descricao?.curta ?? "",
    descricaoCompleta: dados.descricao?.completa ?? "",
    caracteristicas: dados.descricao?.caracteristicas ?? [],
    beneficios: dados.descricao?.beneficios ?? [],
    modoDeUso: dados.descricao?.modoDeUso ?? null,
    composicao: dados.descricao?.composicao ?? null,
    precaucoes: dados.descricao?.precaucoes ?? [],
    precoCentavos: dados.precificacao?.precoVendaCentavos ?? 0,
    precoPromocionalCentavos: dados.precificacao?.precoPromocionalCentavos ?? null,
    custoCentavos: dados.precificacao?.custoAquisicaoCentavos ?? null,
    controlarEstoque: dados.estoque?.controlarEstoque ?? true,
    estoqueMinimo: dados.estoque?.quantidadeMinima ?? 0,
    estoqueInicial: dados.estoque?.quantidadeFisica ?? 0,
    imagens: (dados.midias ?? [])
      .map((m) => ({ url: m.urlPublica ?? m.urlOrigem ?? "", caminhoStorage: null, alt: m.descricaoAlternativa ?? "" }))
      .filter((m) => /^https:\/\//.test(m.url)),
    dimensoes: {
      pesoGramas: emb.pesoGramas ?? dados.logistica?.produto?.pesoGramas ?? 300,
      alturaCm: mmParaCm(emb.alturaMilimetros),
      larguraCm: mmParaCm(emb.larguraMilimetros),
      comprimentoCm: mmParaCm(emb.comprimentoMilimetros),
    },
    seoTitulo: dados.seo?.titulo ?? null,
    seoDescricao: dados.seo?.descricao ?? null,
    classificacaoAdulta: true,
  };
}

/* =========================================================
   CONFERIR VÍDEO ENVIADO AO STORAGE

   O navegador envia o arquivo direto ao Storage; aqui o
   backend confere caminho, existência, tipo e tamanho,
   sem confiar nos valores enviados pelo cliente.
========================================================= */

async function conferirVideoNoStorage(
  produtoId: string,
  caminho: string,
  url: string,
  ordem: number,
): Promise<{ tipoConteudo: "video/mp4" | "video/webm"; tamanhoBytes: number }> {
  const rotulo = `Vídeo ${ordem + 1}:`;

  if (!caminho.startsWith(`produtos/${produtoId}/`) || caminho.includes("..")) {
    falhar("invalid-argument", `${rotulo} o arquivo não pertence a este produto.`);
  }

  if (!url.startsWith("https://firebasestorage.googleapis.com/v0/b/") || !url.includes(encodeURIComponent(caminho))) {
    falhar("invalid-argument", `${rotulo} endereço de download inválido. Envie o vídeo novamente.`);
  }

  const arquivo = adminStorage.bucket().file(caminho);
  const [existe] = await arquivo.exists();
  if (!existe) falhar("invalid-argument", `${rotulo} o arquivo não foi encontrado. Envie novamente.`);

  const [metadados] = await arquivo.getMetadata();
  const tipo = String(metadados.contentType ?? "");
  const tamanho = Number(metadados.size ?? 0);

  if (!tipoVideoPermitido(tipo)) falhar("invalid-argument", `${rotulo} use MP4 ou WebM.`);
  if (!(tamanho > 0 && tamanho <= LIMITE_VIDEO_BYTES)) falhar("invalid-argument", `${rotulo} o arquivo passa do limite de 30 MB.`);

  return { tipoConteudo: tipo, tamanhoBytes: tamanho };
}

/* =========================================================
   SALVAR (CRIAR OU ATUALIZAR)
========================================================= */

export async function salvarProduto(
  id: string | null,
  entrada: EntradaProduto,
  versaoEsperada: number | null,
  estoqueInicial: number,
  responsavel: string,
  novoId: string | null = null,
): Promise<{ id: string; versao: number; sku: string }> {
  // `novoId` permite ao painel enviar imagens para produtos/{id}/ antes do primeiro salvamento.
  const produtoId = id ?? novoId ?? adminDb.collection("produtos").doc().id;
  if (entrada.linkOrigem && !extrairSlugMiess(entrada.linkOrigem)) {
    falhar("invalid-argument", "Informe o link de um produto da Miess no formato https://www.miess.com.br/nome-do-produto/p");
  }
  const slug = entrada.slug || gerarSlug(entrada.nome);
  if (!slug) falhar("invalid-argument", "Não foi possível gerar o endereço (slug) do produto.");

  // Imagens externas (importação) são copiadas para o Storage da loja.
  const imagens: ProdutoLoja["imagens"] = [];
  for (const [ordem, imagem] of entrada.imagens.entries()) {
    if (imagem.caminhoStorage || urlDoNossoStorage(imagem.url)) {
      imagens.push({ id: imagem.id ?? randomUUID().slice(0, 12), url: imagem.url, caminhoStorage: imagem.caminhoStorage, alt: imagem.alt || entrada.nome, ordem });
      continue;
    }
    try {
      const copia = await copiarImagemExterna(imagem.url, produtoId);
      imagens.push({ id: imagem.id ?? randomUUID().slice(0, 12), ...copia, alt: imagem.alt || entrada.nome, ordem });
    } catch (erro) {
      falhar("invalid-argument", `Não foi possível copiar a imagem ${ordem + 1}. Envie o arquivo manualmente.`, { motivo: erro instanceof Error ? erro.message : "" });
    }
  }

  // Vídeos: link do YouTube é normalizado; arquivo é conferido no Storage.
  const videos: VideoProduto[] = [];
  for (const [ordem, video] of entrada.videos.entries()) {
    const idVideo = video.id ?? randomUUID().slice(0, 12);

    if (video.tipo === "youtube") {
      const youtubeId = extrairIdYoutube(video.url);
      if (!youtubeId) {
        falhar("invalid-argument", `Vídeo ${ordem + 1}: informe um link válido do YouTube (youtube.com ou youtu.be).`);
      }
      videos.push({ id: idVideo, tipo: "youtube", youtubeId, url: `https://www.youtube.com/watch?v=${youtubeId}`, ordem });
      continue;
    }

    const conferido = await conferirVideoNoStorage(produtoId, video.caminhoStorage, video.url, ordem);
    videos.push({
      id: idVideo, tipo: "arquivo", url: video.url, caminhoStorage: video.caminhoStorage,
      tipoConteudo: conferido.tipoConteudo, tamanhoBytes: conferido.tamanhoBytes, ordem,
    });
  }

  const refProduto = adminDb.collection("produtos").doc(produtoId);
  let versaoFinal = 1;
  let skuFinal = "";
  let sincronizar = false;

  await adminDb.runTransaction(async (t) => {
    const atualDoc = await t.get(refProduto);
    const atual = atualDoc.exists ? (atualDoc.data() as Partial<ProdutoLoja> & Legado) : null;
    if (id && !atual) falhar("not-found", "Produto não encontrado.");
    if (!id && atual) falhar("already-exists", "Já existe um produto com este identificador.");
    if (atual && versaoEsperada !== null && (atual.versao ?? 1) !== versaoEsperada) {
      falhar("aborted", "Este produto foi alterado por outra pessoa. Recarregue antes de salvar.");
    }

    /* ---------------------------------------------------
       SKU AUTOMÁTICO

       Definido na criação, a partir da categoria, e
       mantido nas edições. Rascunhos importados mantêm
       o SKU que já estava no documento.
    --------------------------------------------------- */

    const skuExistente = (atual?.sku ?? atual?.identificacao?.sku) as string | undefined;

    const categoriasDocs = entrada.categoriaIds.length > 0
      ? await t.getAll(...entrada.categoriaIds.map((c) => adminDb.collection("categorias").doc(c)))
      : [];
    const categoriasSelecionadas = categoriasDocs
      .filter((d) => d.exists)
      .map((d) => ({
        id: d.id,
        paiId: (d.data()?.paiId as string | null | undefined) ?? null,
        codigo: (d.data()?.codigo as string | null | undefined) ?? null,
      }));

    let skuProduto: string;
    let reservaSku: SkuReservado | null = null;

    if (skuExistente) {
      skuProduto = skuExistente.toUpperCase();
    } else {
      const idCategoria = escolherCategoriaParaSku(categoriasSelecionadas, entrada.categoriaIds);
      const categoriaEscolhida = categoriasSelecionadas.find((c) => c.id === idCategoria);
      const codigo = categoriaEscolhida ? categoriaEscolhida.codigo : CODIGO_CATEGORIA_PADRAO;

      if (!codigo || (codigo !== CODIGO_CATEGORIA_PADRAO && !codigoCategoriaValido(codigo))) {
        falhar("failed-precondition", "A categoria escolhida ainda não tem código para gerar o SKU. Abra Categorias, edite a categoria e salve.");
      }

      reservaSku = await reservarSkuAutomatico(t, adminDb, codigo);
      if (!reservaSku) falhar("resource-exhausted", "Não há números de SKU disponíveis para esta categoria.");
      skuProduto = reservaSku.sku;
    }

    /* ---------------------------------------------------
       SKU DAS VARIAÇÕES

       Variações já existentes mantêm o SKU. As novas
       recebem SKU do produto + atributos.
    --------------------------------------------------- */

    const variacoesAnteriores = new Map((atual?.versaoSchema === 2 ? (atual.variacoes ?? []) : []).map((v) => [v.id, v]));
    const skusExistentesVariacoes = entrada.variacoes
      .map((v) => (v.id ? variacoesAnteriores.get(v.id)?.sku : undefined))
      .filter((s): s is string => Boolean(s))
      .map((s) => s.toUpperCase());
    const ocupadosVariacoes = new Set<string>([skuProduto, ...skusExistentesVariacoes]);
    const skusVariacoes = entrada.variacoes.map((v) => {
      const anterior = v.id ? variacoesAnteriores.get(v.id) : undefined;
      if (anterior) return anterior.sku;
      const sku = gerarSkuVariacao(skuProduto, v.atributos, ocupadosVariacoes);
      ocupadosVariacoes.add(sku);
      return sku;
    });

    // Unicidade de slug e SKUs por documentos de reserva.
    const skus = [skuProduto, ...skusVariacoes].map((s) => s.toUpperCase());
    const refsSku = skus.map((s) => adminDb.collection("reservasSku").doc(s));
    const refSlug = adminDb.collection("reservasSlug").doc(slug);
    const [slugDoc, ...skuDocs] = await t.getAll(refSlug, ...refsSku);
    if (slugDoc.exists && slugDoc.data()?.produtoId !== produtoId) falhar("already-exists", "Já existe um produto com este endereço (slug).");
    skuDocs.forEach((d, i) => {
      if (d.exists && d.data()?.produtoId !== produtoId) falhar("already-exists", `O SKU ${skus[i]} já está em uso.`);
    });

    const variacoes: VariacaoLoja[] = entrada.variacoes.map((v, indice) => {
      const anterior = v.id ? variacoesAnteriores.get(v.id) : undefined;
      return {
        id: v.id ?? randomUUID().slice(0, 8),
        sku: skusVariacoes[indice],
        gtin: v.gtin,
        nome: v.nome,
        atributos: v.atributos,
        precoCentavos: v.precoCentavos,
        precoPromocionalCentavos: v.precoPromocionalCentavos,
        custoCentavos: v.custoCentavos,
        estoque: { controlar: v.controlarEstoque, fisico: anterior?.estoque.fisico ?? 0, reservado: anterior?.estoque.reservado ?? 0, minimo: v.estoqueMinimo },
        pesoGramas: v.pesoGramas,
        ativo: v.ativo,
      };
    });

    const agora = Timestamp.now();
    const estoqueAnterior = atual?.versaoSchema === 2 ? atual.estoque : undefined;
    const novo: ProdutoLoja = {
      versaoSchema: 2,
      status: (atual?.versaoSchema === 2 ? atual.status : "rascunho") ?? "rascunho",
      nome: entrada.nome,
      slug,
      sku: skuProduto,
      gtin: entrada.gtin,
      marca: entrada.marca,
      fabricante: entrada.fabricante,
      fornecedorId: entrada.fornecedorId,
      categoriaIds: entrada.categoriaIds,
      tags: entrada.tags,
      descricaoCurta: entrada.descricaoCurta,
      descricaoCompleta: entrada.descricaoCompleta,
      caracteristicas: entrada.caracteristicas,
      beneficios: entrada.beneficios,
      modoDeUso: entrada.modoDeUso,
      composicao: entrada.composicao,
      precaucoes: entrada.precaucoes,
      precoCentavos: entrada.precoCentavos,
      precoPromocionalCentavos: entrada.precoPromocionalCentavos,
      promocaoInicio: entrada.promocaoInicio ? Timestamp.fromDate(new Date(entrada.promocaoInicio)) : null,
      promocaoFim: entrada.promocaoFim ? Timestamp.fromDate(new Date(entrada.promocaoFim)) : null,
      custoCentavos: entrada.custoCentavos,
      estoque: { controlar: entrada.controlarEstoque, fisico: estoqueAnterior?.fisico ?? 0, reservado: estoqueAnterior?.reservado ?? 0, minimo: entrada.estoqueMinimo },
      variacoes,
      opcoes: entrada.opcoes,
      imagens,
      videos,
      dimensoes: entrada.dimensoes,
      seoTitulo: entrada.seoTitulo,
      seoDescricao: entrada.seoDescricao,
      classificacaoAdulta: entrada.classificacaoAdulta,
      destaque: entrada.destaque,
      novidade: entrada.novidade,
      vendas: (atual?.vendas as number | undefined) ?? 0,
      avaliacaoMedia: (atual?.avaliacaoMedia as number | null | undefined) ?? null,
      totalAvaliacoes: (atual?.totalAvaliacoes as number | undefined) ?? 0,
      origem: {
        tipo: atual?.origem?.tipo === "importacao_url" ? "importacao_url" : "manual",
        importacaoId: atual?.origem?.importacaoId ?? null,
        linkOrigem: entrada.linkOrigem || null,
      },
      criadoEm: (atual?.criadoEm as Timestamp | undefined) ?? agora,
      atualizadoEm: agora,
      criadoPor: (atual?.criadoPor as string | undefined) ?? responsavel,
      atualizadoPor: responsavel,
      versao: ((atual?.versao as number | undefined) ?? 0) + 1,
      publicadoEm: (atual?.publicadoEm as Timestamp | null | undefined) ?? null,
    };
    versaoFinal = novo.versao;
    sincronizar = novo.status === "publicado";

    // Libera reservas antigas de slug/SKU que deixaram de ser usadas.
    const slugAntigo = (atual?.slug as string | undefined) ?? atual?.identificacao?.slug;
    if (slugAntigo && slugAntigo !== slug) t.delete(adminDb.collection("reservasSlug").doc(slugAntigo));
    const skusAntigos = atual?.versaoSchema === 2
      ? [atual.sku, ...(atual.variacoes ?? []).map((v) => v.sku)].filter(Boolean).map((s) => String(s).toUpperCase())
      : [];
    for (const antigo of skusAntigos) if (!skus.includes(antigo)) t.delete(adminDb.collection("reservasSku").doc(antigo));

    t.set(refSlug, { produtoId, atualizadoEm: agora });
    refsSku.forEach((r) => t.set(r, { produtoId, atualizadoEm: agora }));
    if (reservaSku) registrarContadorSku(t, reservaSku);
    skuFinal = skuProduto;

    // Estoque inicial ao converter rascunho importado/novo.
    if (!estoqueAnterior && estoqueInicial > 0 && variacoes.length === 0) {
      t.create(adminDb.collection("movimentacoesEstoque").doc(), {
        produtoId, variacaoId: null, tipo: "entrada", deltaFisico: estoqueInicial, deltaReservado: 0,
        saldoFisicoApos: estoqueInicial, motivo: "Estoque inicial", pedidoId: null, responsavel, criadoEm: FieldValue.serverTimestamp(),
      });
      novo.estoque.fisico = estoqueInicial;
    }
    t.set(refProduto, { ...novo, alertaEstoque: calcularAlertaEstoque(novo) });
  });

  if (sincronizar) await sincronizarProdutoPublico(produtoId);
  return { id: produtoId, versao: versaoFinal, sku: skuFinal };
}

export async function alterarPublicacao(id: string, status: "publicado" | "rascunho" | "arquivado", responsavel: string): Promise<void> {
  const ref = adminDb.collection("produtos").doc(id);
  await adminDb.runTransaction(async (t) => {
    const doc = await t.get(ref);
    const produto = doc.data() as ProdutoLoja | undefined;
    if (!produto) falhar("not-found", "Produto não encontrado.");
    if (produto.versaoSchema !== 2) falhar("failed-precondition", "Revise e salve o produto antes de publicar.");
    if (status === "publicado") {
      const pendencias: string[] = [];
      if (produto.imagens.length === 0) pendencias.push("pelo menos uma imagem");
      if (produto.categoriaIds.length === 0) pendencias.push("uma categoria");
      if (!produto.descricaoCurta && !produto.descricaoCompleta) pendencias.push("uma descrição");
      if (produto.precoCentavos <= 0) pendencias.push("preço de venda");
      if (pendencias.length) falhar("failed-precondition", `Para publicar, informe: ${pendencias.join(", ")}.`);
    }
    t.update(ref, {
      status,
      atualizadoPor: responsavel,
      atualizadoEm: FieldValue.serverTimestamp(),
      versao: FieldValue.increment(1),
      ...(status === "publicado" && !produto.publicadoEm ? { publicadoEm: FieldValue.serverTimestamp() } : {}),
    });
  });
  await sincronizarProdutoPublico(id);
}

export async function movimentarEstoque(
  produtoId: string,
  variacaoId: string | null,
  tipo: "entrada" | "saida" | "ajuste",
  quantidade: number,
  motivo: string,
  responsavel: string,
): Promise<{ fisico: number }> {
  let fisico = 0;
  let mudou: string[] = [];
  await adminDb.runTransaction(async (t) => {
    const doc = await t.get(adminDb.collection("produtos").doc(produtoId));
    const produto = doc.data() as ProdutoLoja | undefined;
    if (!produto || produto.versaoSchema !== 2) falhar("not-found", "Produto não encontrado.");
    const item = variacaoId ? produto.variacoes.find((v) => v.id === variacaoId)?.estoque : produto.estoque;
    if (!item) falhar("not-found", "Variação não encontrada.");
    let delta = tipo === "entrada" ? quantidade : tipo === "saida" ? -quantidade : quantidade - item.fisico;
    if (tipo === "ajuste" && quantidade < item.reservado) falhar("failed-precondition", `Há ${item.reservado} unidade(s) reservadas para pedidos. O ajuste não pode ficar abaixo disso.`);
    if (item.fisico + delta < item.reservado) falhar("failed-precondition", "A saída deixaria o estoque abaixo das unidades reservadas.");
    if (delta === 0) delta = 0;
    const ajuste: AjusteEstoque = { produtoId, variacaoId, deltaFisico: delta, deltaReservado: 0, tipo, motivo };
    const mapa = new Map([[produtoId, produto]]);
    mudou = aplicarAjustes(t, mapa, [ajuste], responsavel, { validarDisponibilidade: false });
    fisico = item.fisico + delta;
  });
  if (mudou.length > 0) await sincronizarProdutoPublico(produtoId);
  else {
    const doc = await adminDb.collection("produtos").doc(produtoId).get();
    if (doc.data()?.status === "publicado") await sincronizarProdutoPublico(produtoId);
  }
  return { fisico };
}
