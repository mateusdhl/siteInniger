import { expect, test } from "@playwright/test";
import { prepararVisitante } from "./apoio";

test("aviso de maioridade bloqueia até a confirmação", async ({ page }) => {
  await page.goto("/");
  const dialogo = page.getByRole("dialog", { name: /18 anos/ });
  await expect(dialogo).toContainText("18 anos");
  await dialogo.getByRole("button", { name: /Sim, tenho 18 anos/ }).click();
  await expect(dialogo).toBeHidden();
  await page.reload();
  await expect(page.getByRole("dialog", { name: /18 anos/ })).toHaveCount(0);
});

test.describe("navegação", () => {
  test.beforeEach(async ({ page }) => prepararVisitante(page));

  test("home mostra a logo original e produtos do banco", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("header img[alt='Inniger']").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Destaques" })).toBeVisible();
    await expect(page.getByText("Vibrador recarregável em silicone").first()).toBeVisible();
    await expect(page).toHaveTitle(/Inniger/);
  });

  test("busca, filtro de categoria e página de produto", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("search").first().getByRole("searchbox").fill("gel");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/busca\?q=gel/);
    await expect(page.getByText("Gel lubrificante base água 60 ml")).toBeVisible();

    await page.goto("/categoria/brinquedos");
    await expect(page.getByText("Vibrador recarregável em silicone")).toBeVisible();
    await expect(page.getByText("Gel lubrificante base água 60 ml")).toHaveCount(0);

    await page.getByText("Vibrador recarregável em silicone").click();
    await expect(page).toHaveURL(/\/produto\/vibrador-recarregavel-em-silicone/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vibrador recarregável em silicone");
    const jsonLd = await page.locator("script[type='application/ld+json']").allTextContents();
    expect(jsonLd.join("")).toContain("\"@type\":\"Product\"");
    await expect(page.locator("link[rel='canonical']")).toHaveAttribute("href", /\/produto\/vibrador-recarregavel-em-silicone$/);
  });

  test("produto esgotado não pode ser comprado", async ({ page }) => {
    await page.goto("/produto/body-de-renda");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Body de renda");
    await expect(page.getByText(/esgotado/i).first()).toBeVisible();
  });

  test("página inexistente mostra 404 amigável", async ({ page }) => {
    await page.goto("/rota-que-nao-existe");
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  });

  test("páginas legais existem", async ({ page }) => {
    for (const [rota, titulo] of [["/privacidade", /privacidade/i], ["/termos", /termos/i], ["/trocas-e-devolucoes", /troca/i], ["/entrega", /entrega/i]] as const) {
      await page.goto(rota);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(titulo);
    }
  });
});
