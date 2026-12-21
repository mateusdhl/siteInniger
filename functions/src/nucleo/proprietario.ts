/* =========================================================
   UID DO PROPRIETÁRIO (super_admin)

   Somente a conta configurada em INNIGER_SUPER_ADMIN_UID
   pode possuir o cargo de proprietário.
========================================================= */

export function obterUidProprietario(): string | null {
  const uid = process.env.INNIGER_SUPER_ADMIN_UID?.trim();
  if (!uid || uid.length > 128 || /^COLE_AQUI|^SEU_/i.test(uid)) return null;
  return uid;
}

/** Origens aceitas por CORS nas APIs chamáveis. */
export function origensCors(): (string | RegExp)[] | boolean {
  const origens = (process.env.INNIGER_ORIGENS_PERMITIDAS ?? process.env.INNIGER_APP_URL ?? "")
    .split(",").map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean);
  if (process.env.FUNCTIONS_EMULATOR === "true") {
    origens.push("http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4173", "http://127.0.0.1:4173");
  }
  if (origens.length === 0) return true;
  const comWww = origens.flatMap((o) => {
    try {
      const url = new URL(o);
      if (url.hostname.startsWith("www.")) return [o];
      return [o, `${url.protocol}//www.${url.host}`];
    } catch {
      return [];
    }
  });
  // Pré-visualizações do Cloudflare Pages (*.pages.dev) do próprio projeto.
  const preview = process.env.INNIGER_ORIGEM_PREVIEW?.trim();
  return preview ? [...comWww, new RegExp(`^https://([a-z0-9-]+\\.)?${preview.replace(/\./g, "\\.")}$`)] : comWww;
}
