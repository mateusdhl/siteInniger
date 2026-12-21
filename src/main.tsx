import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import AuthProvider from "./contexts/AuthProvider";
import { ProvedorAvisos, ProvedorCarrinho, ProvedorLoja } from "./loja/contexto/Provedores";

import "./index.css";

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("[Inniger] Elemento raiz da aplicação não encontrado.");

createRoot(rootElement).render(
  <StrictMode>
    <AuthProvider>
      <ProvedorAvisos>
        <ProvedorLoja>
          <ProvedorCarrinho>
            <App />
          </ProvedorCarrinho>
        </ProvedorLoja>
      </ProvedorAvisos>
    </AuthProvider>
  </StrictMode>,
);
