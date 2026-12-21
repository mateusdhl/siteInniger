import { useEffect } from "react";
import { ambiente } from "../config/ambiente";

/* Metadados por página (SPA). O worker do Cloudflare injeta os
   mesmos dados no HTML inicial para robôs que não executam JS. */

interface Seo {
  titulo: string;
  descricao?: string;
  caminho?: string;
  imagem?: string | null;
  tipo?: "website" | "product";
  jsonLd?: object | null;
  semIndice?: boolean;
}

function meta(atributo: "name" | "property", chave: string, valor: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${atributo}="${chave}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(atributo, chave);
    document.head.appendChild(el);
  }
  el.content = valor;
}

export function useSeo({ titulo, descricao, caminho, imagem, tipo = "website", jsonLd, semIndice }: Seo) {
  const ld = jsonLd ? JSON.stringify(jsonLd) : "";
  useEffect(() => {
    const tituloFinal = titulo.includes("Inniger") ? titulo : `${titulo} | Inniger`;
    document.title = tituloFinal;
    const desc = descricao ?? "Inniger: bem-estar íntimo com discrição, informação e cuidado. Loja exclusiva para maiores de 18 anos.";
    const url = `${ambiente.urlSite}${caminho ?? location.pathname}`;
    meta("name", "description", desc.slice(0, 170));
    meta("name", "robots", semIndice ? "noindex, nofollow" : "index, follow");
    meta("property", "og:title", tituloFinal);
    meta("property", "og:description", desc.slice(0, 200));
    meta("property", "og:type", tipo);
    meta("property", "og:url", url);
    meta("property", "og:image", imagem ?? `${ambiente.urlSite}/og-inniger.jpg`);
    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = url;
    document.getElementById("jsonld-pagina")?.remove();
    // JSON-LD injetado na borda (Cloudflare) para buscadores: a SPA assume a partir daqui.
    document.head.querySelectorAll('script[data-seo="borda"]').forEach((s) => s.remove());
    if (ld) {
      const script = document.createElement("script");
      script.type = "application/ld+json";
      script.id = "jsonld-pagina";
      script.textContent = ld;
      document.head.appendChild(script);
    }
  }, [titulo, descricao, caminho, imagem, tipo, ld, semIndice]);
}
