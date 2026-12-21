import { expect, test, type Page } from "@playwright/test";
import { prepararVisitante, SENHA_LOCAL } from "./apoio";

async function entrar(page: Page, email: string) {
  await prepararVisitante(page);
  await page.goto("/admin/login");
  await page.getByLabel("E-mail administrativo").fill(email);
  await page.getByRole("textbox", { name: "Senha", exact: true }).fill(SENHA_LOCAL);
  await page.locator("button[type='submit']").click();
  await expect(page).toHaveURL(/\/admin(\/)?$/, { timeout: 30_000 });
}

test("rotas administrativas exigem login", async ({ page }) => {
  await prepararVisitante(page);
  await page.goto("/admin/produtos");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("proprietário vê painel com dados reais e gerencia pedidos", async ({ page }) => {
  await entrar(page, "proprietario@example.com");
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
  await page.getByRole("link", { name: "Pedidos" }).first().click();
  await expect(page.getByRole("heading", { name: "Pedidos" })).toBeVisible();
  await page.getByRole("link", { name: "Produtos" }).first().click();
  await expect(page.getByText("DEMO-VIB-01")).toBeVisible();
  await page.getByRole("link", { name: "Equipe" }).click();
  await expect(page.getByText("Adicionar ou alterar membro")).toBeVisible();
});

test("operador não acessa financeiro nem equipe", async ({ page }) => {
  await entrar(page, "operador@example.com");
  await expect(page.getByRole("link", { name: "Financeiro" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Equipe" })).toHaveCount(0);
  await page.goto("/admin/financeiro");
  await expect(page.getByRole("heading", { name: "Financeiro" })).toHaveCount(0);
});
