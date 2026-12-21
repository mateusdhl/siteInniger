/* =========================================================
   INNIGER — Cloudflare Pages (modo avançado)

   Responsabilidades (somente leitura de dados PÚBLICOS):
   - /sitemap.xml gerado a partir de `catalogoIndice` e `publico/vitrine`;
   - metatags, canonical, Open Graph e JSON-LD nas páginas de produto e
     categoria (buscadores e prévias de links recebem HTML já preenchido);
   - fallback de SPA e arquivos estáticos via env.ASSETS.

   Não usa credenciais: lê apenas coleções com leitura pública nas
   regras do Firestore. Variáveis (Pages > Settings > Variables):
   FIREBASE_PROJECT_ID (obrigatória), SITE_URL (opcional).
========================================================= */

const CACHE_SEGUNDOS = 600;
const ROTAS_PRIVADAS = /^\/(admin|minha-conta|checkout|carrinho|pedido|login|cadastro|recuperar-senha|verificar-email)(\/|$)/;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const caminho = url.pathname;

    // Redireciona www → domínio principal (SEO: uma única URL canônica).
    const site = (env.SITE_URL || `${url.protocol}//${url.host}`).replace(/\/+$/, "");
    const hostCanonico = new URL(site).host;
    if (url.host === `www.${hostCanonico}`) {
      return Response.redirect(`${site}${caminho}${url.search}`, 301);
    }

    if (request.method !== "GET" && request.method !== "HEAD") return env.ASSETS.fetch(request);

    try {
      if (caminho === "/sitemap.xml") return await comCache(request, ctx, () => gerarSitemap(env, site));
      const produto = caminho.match(/^\/produto\/([a-z0-9-]{1,120})\/?$/);
      if (produto) return await comCache(request, ctx, () => paginaProduto(request, env, site, produto[1]));
      const categoria = caminho.match(/^\/categoria\/([a-z0-9-]{1,120})\/?$/);
      if (categoria) return await comCache(request, ctx, () => paginaCategoria(request, env, site, categoria[1]));
    } catch (erro) {
      // Falha na leitura pública não derruba a loja: cai para a SPA.
      console.error("worker_seo_falhou", caminho, String(erro && erro.message ? erro.message : erro));
    }

    const resposta = await env.ASSETS.fetch(request);
    if (ROTAS_PRIVADAS.test(caminho) && (resposta.headers.get("content-type") || "").includes("text/html")) {
      const r = new Response(resposta.body, resposta);
      r.headers.set("X-Robots-Tag", "noindex, nofollow");
      r.headers.set("Cache-Control", "no-store");
      return r;
    }
    return resposta;
  },
};

/* ---------------------- cache de borda ---------------------- */

async function comCache(request, ctx, gerar) {
  const cache = caches.default;
  const chave = new Request(new URL(request.url).toString(), { method: "GET" });
  const salvo = await cache.match(chave);
  if (salvo) return salvo;
  const resposta = await gerar();
  if (resposta.status === 200) {
    const r = new Response(resposta.body, resposta);
    r.headers.set("Cache-Control", `public, max-age=${CACHE_SEGUNDOS}`);
    ctx.waitUntil(cache.put(chave, r.clone()));
    return r;
  }
  return resposta;
}

/* ---------------------- Firestore REST (público) ---------------------- */

function base(env) {
  // FIRESTORE_REST_URL só existe em testes locais (aponta para o emulador).
  if (env.FIRESTORE_REST_URL) return env.FIRESTORE_REST_URL.replace(/\/+$/, "");
  if (!env.FIREBASE_PROJECT_ID) throw new Error("FIREBASE_PROJECT_ID não configurado no Cloudflare Pages");
  return `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
}

function valor(v) {
  if (!v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return v.timestampValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(valor);
  if ("mapValue" in v) return campos(v.mapValue.fields || {});
  return null;
}

function campos(f) {
  const o = {};
  for (const [k, v] of Object.entries(f || {})) o[k] = valor(v);
  return o;
}

async function lerDocumento(env, caminho) {
  const r = await fetch(`${base(env)}/${caminho}`, { cf: { cacheTtl: CACHE_SEGUNDOS } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Firestore ${r.status}`);
  return campos((await r.json()).fields);
}

async function listar(env, colecao) {
  const docs = [];
  let token = "";
  for (let i = 0; i < 20; i++) {
    const r = await fetch(`${base(env)}/${colecao}?pageSize=300${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`);
    if (!r.ok) throw new Error(`Firestore ${r.status}`);
    const j = await r.json();
    for (const d of j.documents || []) docs.push({ id: d.name.split("/").pop(), ...campos(d.fields), atualizadoEm: d.updateTime });
    if (!j.nextPageToken) break;
    token = j.nextPageToken;
  }
  return docs;
}

async function produtoPorSlug(env, slug) {
  const r = await fetch(`${base(env)}:runQuery`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "catalogo" }],
        where: { fieldFilter: { field: { fieldPath: "slug" }, op: "EQUAL", value: { stringValue: slug } } },
        limit: 1,
      },
    }),
  });
  if (!r.ok) throw new Error(`Firestore ${r.status}`);
  const linhas = await r.json();
  const doc = linhas.find((l) => l.document);
  return doc ? { id: doc.document.name.split("/").pop(), ...campos(doc.document.fields) } : null;
}

/* ---------------------- sitemap ---------------------- */

async function gerarSitemap(env, site) {
  const [partes, vitrine] = await Promise.all([listar(env, "catalogoIndice"), lerDocumento(env, "publico/vitrine")]);
  const urls = [
    { loc: `${site}/`, prioridade: "1.0" },
    { loc: `${site}/produtos`, prioridade: "0.9" },
    { loc: `${site}/ofertas`, prioridade: "0.7" },
    { loc: `${site}/novidades`, prioridade: "0.7" },
  ];
  for (const c of (vitrine && vitrine.categorias) || []) urls.push({ loc: `${site}/categoria/${c.slug}`, prioridade: "0.8" });
  for (const parte of partes) {
    for (const p of Object.values(parte.itens || {})) {
      urls.push({ loc: `${site}/produto/${p.s}`, prioridade: "0.8", lastmod: parte.atualizadoEm });
    }
  }
  for (const pagina of ["sobre", "entrega", "trocas-e-devolucoes", "privacidade", "termos", "cookies", "atendimento"]) {
    urls.push({ loc: `${site}/${pagina}`, prioridade: "0.3" });
  }
  const corpo = urls.map((u) =>
    `<url><loc>${xml(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod.slice(0, 10)}</lastmod>` : ""}<priority>${u.prioridade}</priority></url>`,
  ).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${corpo}</urlset>`, {
    headers: { "content-type": "application/xml; charset=utf-8" },
  });
}

/* ---------------------- páginas com metatags ---------------------- */

async function htmlBase(request, env) {
  return env.ASSETS.fetch(new Request(new URL("/", request.url), request));
}

async function paginaProduto(request, env, site, slug) {
  const [html, p] = await Promise.all([htmlBase(request, env), produtoPorSlug(env, slug)]);
  if (!p) return marcar(html, { status: 404, titulo: "Produto não encontrado | Inniger", noindex: true });
  const preco = p.precoCentavos;
  const descricao = limitar(p.seoDescricao || p.descricaoCurta || "", 160);
  const imagem = (p.imagens && p.imagens[0] && p.imagens[0].url) || `${site}/og-inniger.jpg`;
  const url = `${site}/produto/${p.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.nome,
    description: descricao,
    sku: p.sku || undefined,
    brand: p.marca ? { "@type": "Brand", name: p.marca } : undefined,
    image: [imagem],
    url,
    offers: {
      "@type": "Offer",
      priceCurrency: "BRL",
      price: (preco / 100).toFixed(2),
      availability: p.disponivel === false ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
      url,
    },
    aggregateRating: p.totalAvaliacoes > 0 ? { "@type": "AggregateRating", ratingValue: p.avaliacaoMedia, reviewCount: p.totalAvaliacoes } : undefined,
  };
  return marcar(html, { titulo: `${p.seoTitulo || p.nome} | Inniger`, descricao, url, imagem, tipo: "product", jsonLd });
}

async function paginaCategoria(request, env, site, slug) {
  const [html, vitrine] = await Promise.all([htmlBase(request, env), lerDocumento(env, "publico/vitrine")]);
  const c = ((vitrine && vitrine.categorias) || []).find((x) => x.slug === slug);
  if (!c) return marcar(html, { status: 404, titulo: "Categoria não encontrada | Inniger", noindex: true });
  return marcar(html, {
    titulo: `${c.seoTitulo || c.nome} | Inniger`,
    descricao: limitar(c.seoDescricao || c.descricao || `${c.nome} na Inniger: compra segura e embalagem discreta.`, 160),
    url: `${site}/categoria/${c.slug}`,
  });
}

function marcar(html, m) {
  const meta = (atributo, nome, conteudo) => ({
    element(el) { if (el.getAttribute(atributo) === nome && conteudo) el.setAttribute("content", conteudo); },
  });
  let r = new HTMLRewriter()
    .on("title", { element(el) { if (m.titulo) el.setInnerContent(m.titulo); } })
    .on("meta[name='description']", meta("name", "description", m.descricao))
    .on("meta[property='og:title']", meta("property", "og:title", m.titulo))
    .on("meta[property='og:description']", meta("property", "og:description", m.descricao))
    .on("meta[property='og:url']", meta("property", "og:url", m.url))
    .on("meta[property='og:image']", meta("property", "og:image", m.imagem))
    .on("meta[property='og:type']", meta("property", "og:type", m.tipo))
    .on("link[rel='canonical']", { element(el) { if (m.url) el.setAttribute("href", m.url); } })
    .on("head", {
      element(el) {
        if (m.noindex) el.append('<meta name="robots" content="noindex" />', { html: true });
        if (m.jsonLd) el.append(`<script type="application/ld+json" data-seo="borda">${JSON.stringify(m.jsonLd).replace(/</g, "\\u003c")}</script>`, { html: true });
      },
    });
  const resposta = r.transform(html);
  return new Response(resposta.body, { status: m.status || 200, headers: resposta.headers });
}

function limitar(texto, max) {
  const t = String(texto).replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function xml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
