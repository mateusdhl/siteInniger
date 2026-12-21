import { defineConfig, devices } from "@playwright/test";

/**
 * Testes ponta a ponta contra os EMULADORES do Firebase (projeto demo-inniger).
 * Nunca aponte para um projeto real: o build "e2e" só aceita emuladores.
 * Uso: npm run test:e2e (faz build, sobe emuladores, semeia e roda).
 */
const executavel = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;
// Mesma origem do desenvolvimento: o backend local só aceita http://localhost:5173 (CORS e retorno do pagamento).
const base = process.env.E2E_BASE_URL ?? "http://localhost:5173";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL: base,
    locale: "pt-BR",
    trace: "off",
    screenshot: "only-on-failure",
    launchOptions: executavel ? { executablePath: executavel } : {},
  },
  projects: [
    { name: "desktop", testIgnore: /responsivo\.spec\.ts/, use: { ...devices["Desktop Chrome"], launchOptions: executavel ? { executablePath: executavel } : {} } },
    { name: "celular", use: { ...devices["Pixel 7"], launchOptions: executavel ? { executablePath: executavel } : {} }, testMatch: /responsivo\.spec\.ts/ },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npx vite preview --port 5173 --strictPort", url: base, reuseExistingServer: true, timeout: 60_000 },
});
