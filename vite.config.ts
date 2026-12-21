import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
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
});
