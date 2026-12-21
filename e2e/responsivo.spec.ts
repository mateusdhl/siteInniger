import { expect, test } from "@playwright/test";
import { prepararVisitante } from "./apoio";

test.beforeEach(async ({ page }) => prepararVisitante(page));

for (const rota of ["/", "/produtos", "/produto/vibrador-recarregavel-em-silicone", "/carrinho", "/checkout", "/privacidade"]) {
  test(`sem rolagem horizontal em ${rota}`, async ({ page }) => {
    await page.goto(rota);
    await page.waitForLoadState("load");
    await page.waitForTimeout(800);
    const excesso = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(excesso).toBeLessThanOrEqual(1);
  });
}

test("menu móvel abre e navega", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await page.getByRole("complementary", { name: "Menu" }).getByRole("link", { name: "Brinquedos" }).click();
  await expect(page).toHaveURL(/\/categoria\/brinquedos/);
});
