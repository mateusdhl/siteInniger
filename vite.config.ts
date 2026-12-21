import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/** Variáveis sem as quais o build de PRODUÇÃO não deve ser publicado. */
const OBRIGATORIAS_PRODUCAO = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_STORAGE_BUCKET",
  "VITE_FIREBASE_MESSAGING_SENDER_ID",
  "VITE_FIREBASE_APP_ID",
  "VITE_FIREBASE_RECAPTCHA_SITE_KEY",
];

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  // No Cloudflare Pages (CF_PAGES=1) ou com VALIDAR_AMBIENTE=1, falha cedo com mensagem clara
  // em vez de publicar uma página em branco. Detalhes: docs/CONFIGURACAO_AMBIENTE.md.
  if (command === "build" && mode === "production" && (process.env.CF_PAGES === "1" || process.env.VALIDAR_AMBIENTE === "1")) {
    const env = loadEnv(mode, process.cwd(), "VITE_");
    const faltando = OBRIGATORIAS_PRODUCAO.filter((k) => !env[k]?.trim());
    if (faltando.length) {
      throw new Error(`[Inniger] Variáveis obrigatórias ausentes para produção: ${faltando.join(", ")}. Consulte docs/CONFIGURACAO_AMBIENTE.md.`);
    }
    if (env.VITE_USE_FIREBASE_EMULATORS === "true") throw new Error("[Inniger] VITE_USE_FIREBASE_EMULATORS=true não é permitido em produção.");
    if (env.VITE_FIREBASE_PROJECT_ID?.startsWith("demo-")) throw new Error("[Inniger] VITE_FIREBASE_PROJECT_ID não pode ser um projeto demo-* em produção.");
  }

  return {
    plugins: [react(), tailwindcss()],
    build: {
      target: "es2022",
      sourcemap: false,
      // O SDK do Firebase (auth + firestore + functions + app check) é o maior bloco; fica em cache entre deploys.
      chunkSizeWarningLimit: 700,
      rolldownOptions: {
        output: {
          // Separa bibliotecas estáveis em arquivos próprios: melhor cache entre deploys.
          advancedChunks: {
            groups: [
              { name: "firebase-storage", test: /node_modules[\\/](@firebase[\\/]storage|firebase[\\/]storage)[\\/]/, priority: 2 },
              { name: "firebase", test: /node_modules[\\/](@firebase|firebase)[\\/]/ },
              { name: "react", test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            ],
          },
        },
      },
    },
  };
});
