/* =========================================================
   INNIGER - CONFIGURAÇÃO CENTRAL DO FRONTEND

   Todas as variáveis VITE_* são PÚBLICAS (vão para o
   navegador). Nunca coloque segredos aqui.

   Desenvolvimento (`npm run dev`): por padrão usa os
   emuladores do Firebase com o projeto `demo-inniger`,
   sem precisar de nenhum arquivo .env.

   Produção (`npm run build`): exige o arquivo
   `.env.production` (veja .env.example) e App Check.
========================================================= */

const env = import.meta.env;

export class ErroConfiguracaoFrontend extends Error {
  constructor(variavel: string, detalhe: string) {
    super(`[Inniger] Configuração inválida (${variavel}): ${detalhe}. Consulte docs/CONFIGURACAO_AMBIENTE.md.`);
    this.name = "ErroConfiguracaoFrontend";
  }
}

const PLACEHOLDER = /^(SUA_|SEU_|<|xxx)/i;

function ler(nome: keyof ImportMetaEnv, padrao?: string): string {
  const valor = (env[nome] as string | undefined)?.trim();
  if (!valor || PLACEHOLDER.test(valor)) {
    if (padrao !== undefined) return padrao;
    throw new ErroConfiguracaoFrontend(nome, "variável obrigatória ausente");
  }
  return valor;
}

function porta(nome: keyof ImportMetaEnv, padrao: number): number {
  const valor = Number(ler(nome, String(padrao)));
  if (!Number.isInteger(valor) || valor < 1 || valor > 65535) throw new ErroConfiguracaoFrontend(nome, "porta inválida");
  return valor;
}

const desenvolvimento = env.DEV === true;
const usarEmuladores = desenvolvimento
  ? ler("VITE_USE_FIREBASE_EMULATORS", "true") === "true"
  : ler("VITE_USE_FIREBASE_EMULATORS", "false") === "true";

if (!desenvolvimento && usarEmuladores && env.MODE !== "e2e") {
  throw new ErroConfiguracaoFrontend("VITE_USE_FIREBASE_EMULATORS", "emuladores não podem ser usados no build de produção");
}

const PROJETO_LOCAL = "demo-inniger";

const projectId = usarEmuladores ? ler("VITE_FIREBASE_PROJECT_ID", PROJETO_LOCAL) : ler("VITE_FIREBASE_PROJECT_ID");
if (usarEmuladores && !projectId.startsWith("demo-")) {
  // Projetos demo-* nunca acessam recursos reais, mesmo por engano.
  throw new ErroConfiguracaoFrontend("VITE_FIREBASE_PROJECT_ID", "com emuladores use um projeto demo-* (ex.: demo-inniger)");
}
if (!usarEmuladores && projectId.startsWith("demo-")) {
  throw new ErroConfiguracaoFrontend("VITE_FIREBASE_PROJECT_ID", "projeto demo-* só funciona com emuladores");
}

const regiaoFunctions = ler("VITE_FIREBASE_FUNCTIONS_REGION", "southamerica-east1");
if (!/^[a-z]+-[a-z]+\d$/.test(regiaoFunctions)) throw new ErroConfiguracaoFrontend("VITE_FIREBASE_FUNCTIONS_REGION", "região inválida");

const emuladores = usarEmuladores
  ? {
      host: ler("VITE_FIREBASE_EMULATOR_HOST", "127.0.0.1"),
      auth: porta("VITE_FIREBASE_AUTH_EMULATOR_PORT", 9099),
      firestore: porta("VITE_FIREBASE_FIRESTORE_EMULATOR_PORT", 8080),
      functions: porta("VITE_FIREBASE_FUNCTIONS_EMULATOR_PORT", 5001),
      storage: porta("VITE_FIREBASE_STORAGE_EMULATOR_PORT", 9199),
    }
  : null;

if (emuladores && !/^(127\.0\.0\.1|localhost)$/.test(emuladores.host)) {
  throw new ErroConfiguracaoFrontend("VITE_FIREBASE_EMULATOR_HOST", "os emuladores precisam rodar na máquina local");
}

const apiBaseUrl = emuladores
  ? `http://${emuladores.host}:${emuladores.functions}/${projectId}/${regiaoFunctions}`
  : `https://${regiaoFunctions}-${projectId}.cloudfunctions.net`;

const informada = (env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, "");
if (informada && informada !== apiBaseUrl) {
  throw new ErroConfiguracaoFrontend("VITE_API_BASE_URL", `esperado ${apiBaseUrl} para este projeto e região`);
}

const appCheckAtivo = usarEmuladores ? false : ler("VITE_FIREBASE_APP_CHECK_ENABLED", "true") === "true";
if (!desenvolvimento && !usarEmuladores && !appCheckAtivo) {
  throw new ErroConfiguracaoFrontend("VITE_FIREBASE_APP_CHECK_ENABLED", "App Check é obrigatório em produção");
}
const provedorAppCheck = ler("VITE_FIREBASE_APP_CHECK_PROVIDER", "recaptcha_v3");
if (!["recaptcha_v3", "recaptcha_enterprise"].includes(provedorAppCheck)) {
  throw new ErroConfiguracaoFrontend("VITE_FIREBASE_APP_CHECK_PROVIDER", "use recaptcha_v3 ou recaptcha_enterprise");
}

const timeout = Number(ler("VITE_API_TIMEOUT_MS", "20000"));
if (!Number.isSafeInteger(timeout) || timeout < 1000 || timeout > 60000) throw new ErroConfiguracaoFrontend("VITE_API_TIMEOUT_MS", "use de 1000 a 60000");

const urlSite = ler("VITE_SITE_URL", usarEmuladores ? "http://localhost:5173" : "https://innigersexshop.com.br").replace(/\/+$/, "");

export const ambiente = Object.freeze({
  nomeApp: ler("VITE_APP_NAME", "Inniger"),
  versao: ler("VITE_APP_VERSION", "1.0.0"),
  desenvolvimento,
  usarEmuladores,
  urlSite,
  firebase: {
    apiKey: usarEmuladores ? ler("VITE_FIREBASE_API_KEY", "demo-api-key") : ler("VITE_FIREBASE_API_KEY"),
    authDomain: usarEmuladores ? ler("VITE_FIREBASE_AUTH_DOMAIN", `${projectId}.firebaseapp.com`) : ler("VITE_FIREBASE_AUTH_DOMAIN"),
    projectId,
    storageBucket: usarEmuladores ? ler("VITE_FIREBASE_STORAGE_BUCKET", `${projectId}.appspot.com`) : ler("VITE_FIREBASE_STORAGE_BUCKET"),
    messagingSenderId: usarEmuladores ? ler("VITE_FIREBASE_MESSAGING_SENDER_ID", "000000000000") : ler("VITE_FIREBASE_MESSAGING_SENDER_ID"),
    appId: usarEmuladores ? ler("VITE_FIREBASE_APP_ID", "1:000000000000:web:demo") : ler("VITE_FIREBASE_APP_ID"),
  },
  regiaoFunctions,
  apiBaseUrl,
  apiTimeoutMs: timeout,
  emuladores,
  appCheck: {
    ativo: appCheckAtivo,
    provedor: provedorAppCheck as "recaptcha_v3" | "recaptcha_enterprise",
    siteKey: appCheckAtivo ? ler("VITE_FIREBASE_RECAPTCHA_SITE_KEY") : null,
    debugToken: desenvolvimento ? (env.VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN as string | undefined) ?? null : null,
  },
  contato: {
    whatsapp: (env.VITE_WHATSAPP as string | undefined)?.replace(/\D/g, "") || null,
  },
});
