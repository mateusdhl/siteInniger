/* =========================================================
   INNIGER - MÍDIA DOS PRODUTOS (VÍDEOS)

   Regras puras, sem acesso ao Firestore ou ao Storage.

   - Vídeo por link: somente YouTube. Guardamos apenas o
     identificador de 11 caracteres; a página monta o
     endereço de incorporação. Nenhum HTML vem do admin.
   - Vídeo enviado: MP4 ou WebM, até LIMITE_VIDEO_BYTES.
========================================================= */

export const LIMITE_VIDEO_BYTES = 30 * 1024 * 1024;

export const MAXIMO_VIDEOS_POR_PRODUTO = 3;

export const TIPOS_VIDEO_PERMITIDOS = ["video/mp4", "video/webm"] as const;

export type TipoVideoPermitido = (typeof TIPOS_VIDEO_PERMITIDOS)[number];

const REGEX_ID_YOUTUBE = /^[A-Za-z0-9_-]{11}$/;

const HOSTS_YOUTUBE = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
]);

const HOST_YOUTU_BE = "youtu.be";

function identificadorDoCaminho(url: URL, host: string): string | null {
  if (host === HOST_YOUTU_BE) return url.pathname.slice(1).split("/")[0] ?? null;

  if (!HOSTS_YOUTUBE.has(host)) return null;

  if (url.pathname === "/watch") return url.searchParams.get("v");

  const correspondencia = url.pathname.match(/^\/(shorts|embed|live)\/([^/]+)$/);
  return correspondencia?.[2] ?? null;
}

/**
 * Aceita:
 *   https://www.youtube.com/watch?v=ID
 *   https://youtu.be/ID
 *   https://www.youtube.com/shorts/ID | /embed/ID | /live/ID
 * Retorna o identificador de 11 caracteres, ou null.
 */
export function extrairIdYoutube(valor: string): string | null {
  let url: URL;

  try {
    url = new URL(valor.trim());
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || url.username !== "" || url.password !== "") {
    return null;
  }

  const host = url.hostname.toLowerCase();

  const id = identificadorDoCaminho(url, host);
  return id !== null && REGEX_ID_YOUTUBE.test(id) ? id : null;
}

export function tipoVideoPermitido(tipo: string): tipo is TipoVideoPermitido {
  return (TIPOS_VIDEO_PERMITIDOS as readonly string[]).includes(tipo);
}
