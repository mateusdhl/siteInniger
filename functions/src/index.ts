import { setGlobalOptions } from "firebase-functions/v2";
import { onRequest } from "firebase-functions/v2/https";

/* =========================================================
   CONFIGURAÇÕES GLOBAIS
========================================================= */

setGlobalOptions({
  region: "southamerica-east1",
  maxInstances: 5,
  timeoutSeconds: 30,
  memory: "256MiB",
});

/* =========================================================
   HEALTH CHECK
========================================================= */

export const healthCheck = onRequest(
  {
    cors: false,
    maxInstances: 1,
    timeoutSeconds: 10,
  },
  (request, response) => {
    response.setHeader(
      "Cache-Control",
      "no-store",
    );

    response.setHeader(
      "X-Content-Type-Options",
      "nosniff",
    );

    if (request.method !== "GET") {
      response.setHeader("Allow", "GET");

      response.status(405).json({
        sucesso: false,
        erro: {
          codigo: "METODO_NAO_PERMITIDO",
          mensagem: "Método não permitido.",
        },
      });

      return;
    }

    response.status(200).json({
      sucesso: true,
      dados: {
        status: "online",
        servico: "inniger-api",
        versao: "1.0.0",
        timestamp: new Date().toISOString(),
      },
    });
  },
);

/* =========================================================
   ENDPOINTS DE AUTENTICAÇÃO
========================================================= */

export {
  verificarAdministrador,
} from "./endpoints/autenticacao/verificarAdministrador";

/* =========================================================
   ENDPOINTS DE PRODUTOS
========================================================= */

export {
  cadastrarProduto,
} from "./endpoints/produtos/cadastrarProduto";

/* =========================================================
   ENDPOINTS DE IMPORTAÇÃO DE PRODUTOS
========================================================= */

export {
  importarProduto,
} from "./endpoints/produtos/importarProduto";

export {
  consultarImportacaoProduto,
} from "./endpoints/produtos/consultarImportacaoProduto";

export {
  confirmarCadastroImportado,
} from "./endpoints/produtos/confirmarCadastroImportado";

/* =========================================================
   ENDPOINTS DE GERENCIAMENTO DE FORNECEDORES
========================================================= */

export {
  cadastrarFornecedor,
} from "./endpoints/fornecedores/cadastrarFornecedor";

export {
  listarFornecedores,
} from "./endpoints/fornecedores/listarFornecedores";

export {
  consultarFornecedor,
} from "./endpoints/fornecedores/consultarFornecedor";

export {
  atualizarFornecedor,
} from "./endpoints/fornecedores/atualizarFornecedor";

export {
  alterarStatusFornecedor,
} from "./endpoints/fornecedores/alterarStatusFornecedor";

export {
  atualizarImportacaoFornecedor,
} from "./endpoints/fornecedores/atualizarImportacaoFornecedor";
/* =========================================================
   E-COMMERCE: APIs CHAMÁVEIS, WEBHOOKS E ROTINAS
========================================================= */

export { lojaApi } from "./api/lojaApi";
export { contaApi } from "./api/contaApi";
export { adminApi } from "./api/adminApi";
export { webhookMercadoPago, rotinaLoja } from "./api/webhooks";
