import { expect, test } from "@playwright/test";
import { prepararVisitante } from "./apoio";

test.beforeEach(async ({ page }) => prepararVisitante(page));

test("carrinho recalcula no servidor e aplica cupom", async ({ page }) => {
  await page.goto("/produto/gel-lubrificante-base-agua-60-ml");
  await page.getByRole("button", { name: "Adicionar ao carrinho" }).click();
  await page.goto("/carrinho");
  await expect(page.getByText("Gel lubrificante base água 60 ml").first()).toBeVisible();
  // Preço promocional vem do servidor (R$ 32,90), não do navegador.
  await expect(page.getByText("R$ 32,90").first()).toBeVisible();
  await page.getByRole("textbox", { name: "Cupom de desconto" }).fill("BEMVINDA10");
  await page.getByRole("button", { name: /Aplicar/ }).click();
  // O mínimo do cupom (R$ 50) é validado no servidor.
  await expect(page.getByText("O pedido não atingiu o valor mínimo do cupom.")).toBeVisible();
  await page.getByRole("button", { name: "Aumentar" }).click();
  await page.getByRole("button", { name: "Aumentar" }).click();
  await expect(page.getByText("R$ 98,70").first()).toBeVisible();
  await expect(page.getByText(/Desconto|BEMVINDA10/).first()).toBeVisible();
  await expect(page.getByText("O pedido não atingiu o valor mínimo do cupom.")).toHaveCount(0);
});

test("compra como visitante com pagamento simulado (emulador)", async ({ page }) => {
  await page.goto("/produto/venda-de-cetim");
  await page.getByRole("button", { name: "Comprar agora" }).click();
  await expect(page).toHaveURL(/\/checkout/);

  await page.getByRole("button", { name: "Continuar como visitante" }).click();
  await page.getByRole("textbox", { name: "Nome completo", exact: true }).fill("Pessoa Teste");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill("visitante.teste@example.com");
  await page.getByRole("textbox", { name: "Celular com DDD", exact: true }).fill("11987654321");
  await page.getByRole("textbox", { name: "CPF", exact: true }).fill("52998224725"); // CPF fictício válido (gerador)
  await page.getByLabel(/^CEP/).fill("01310100");
  await page.getByRole("textbox", { name: "Destinatário", exact: true }).fill("Pessoa Teste");
  await page.getByRole("textbox", { name: "Rua / avenida", exact: true }).fill("Avenida Exemplo");
  await page.getByRole("textbox", { name: "Número", exact: true }).fill("100");
  await page.getByRole("textbox", { name: "Bairro", exact: true }).fill("Centro");
  await page.getByRole("textbox", { name: "Cidade", exact: true }).fill("São Paulo");
  await page.getByRole("textbox", { name: "UF", exact: true }).fill("SP");

  await page.locator("input[name='frete']").first().check();
  await page.getByText(/teste local/).first().click();
  await page.getByRole("checkbox", { name: "Declaro que tenho 18 anos ou mais." }).check();
  // Sem aceitar os termos, o pedido não é enviado.
  await page.getByRole("button", { name: "Confirmar pedido" }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await page.getByRole("checkbox", { name: /Li e aceito os/ }).check();
  await page.getByRole("button", { name: "Confirmar pedido" }).click();

  await expect(page).toHaveURL(/\/pedido\/INN-[A-Z0-9]+/, { timeout: 30_000 });
  await expect(page.getByText("Aguardando pagamento").first()).toBeVisible();
  await page.getByRole("button", { name: "Simular aprovação" }).click();
  await expect(page.getByText(/Pago|Pagamento aprovado/).first()).toBeVisible({ timeout: 30_000 });

  // O carrinho foi esvaziado após o pedido.
  await page.goto("/carrinho");
  await expect(page.getByText(/carrinho está vazio/i)).toBeVisible();
});
