import type { Page } from "@playwright/test";

/** Pula o aviso de maioridade e o banner de cookies (já testados em loja.spec). */
export async function prepararVisitante(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("inniger:maioridade", "sim");
    localStorage.setItem("inniger:cookies", JSON.stringify({ versao: 1, analise: false, em: new Date().toISOString() }));
  });
}

export const SENHA_LOCAL = "Inniger#Local2026";
