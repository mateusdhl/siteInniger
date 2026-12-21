import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";

import AuthProvider from "./contexts/AuthProvider";

import "./index.css";

/* =========================================================
   INNIGER - INICIALIZAÇÃO DA APLICAÇÃO
========================================================= */

const rootElement = document.getElementById("root");

/* =========================================================
   VALIDAR ELEMENTO RAIZ
========================================================= */

if (!rootElement) {
  throw new Error(
    "[Inniger] Elemento raiz da aplicação não encontrado.",
  );
}

/* =========================================================
   RENDERIZAR APLICAÇÃO
========================================================= */

createRoot(rootElement).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
);