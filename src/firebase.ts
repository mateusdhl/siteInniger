import {
  initializeApp,
  getApp,
  getApps,
  type FirebaseOptions,
} from "firebase/app";

import {
  getAuth,
  connectAuthEmulator,
} from "firebase/auth";

import {
  getFirestore,
  connectFirestoreEmulator,
} from "firebase/firestore";

import {
  getStorage,
  connectStorageEmulator,
} from "firebase/storage";

import {
  getFunctions,
  connectFunctionsEmulator,
} from "firebase/functions";

import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from "firebase/app-check";

/* =========================================================
   VARIÁVEIS DE AMBIENTE
========================================================= */

const env = import.meta.env;

const ambienteDesenvolvimento = env.DEV;
const ambienteProducao = env.PROD;

const usarEmuladores =
  env.VITE_USE_FIREBASE_EMULATORS === "true";

/* =========================================================
   VALIDAÇÃO DAS CONFIGURAÇÕES
========================================================= */

function validarVariavel(
  nome: string,
  valor: string | undefined,
): string {
  if (
    typeof valor !== "string" ||
    valor.trim().length === 0 ||
    /^(SUA_|SEU_)/i.test(valor.trim())
  ) {
    throw new Error(
      `[Firebase] Variável inválida ou ausente: ${nome}`,
    );
  }

  return valor.trim();
}

function validarPorta(
  nome: string,
  valor: string | undefined,
): number {
  const porta = Number(
    validarVariavel(nome, valor),
  );

  if (
    !Number.isInteger(porta) ||
    porta < 1 ||
    porta > 65535
  ) {
    throw new Error(
      `[Firebase] Porta inválida: ${nome}`,
    );
  }

  return porta;
}

/* =========================================================
   PROTEÇÃO DOS AMBIENTES
========================================================= */

if (
  env.VITE_USE_FIREBASE_EMULATORS !== "true" &&
  env.VITE_USE_FIREBASE_EMULATORS !== "false"
) {
  throw new Error(
    "[Firebase] Configuração dos emuladores inválida.",
  );
}

if (ambienteDesenvolvimento) {
  if (
    !usarEmuladores ||
    env.VITE_APP_ENV !== "development" ||
    env.VITE_FIREBASE_PROJECT_ID !== "demo-inniger"
  ) {
    throw new Error(
      "[Firebase] Ambiente de desenvolvimento inseguro.",
    );
  }
}

if (ambienteProducao) {
  if (
    usarEmuladores ||
    env.VITE_APP_ENV !== "production" ||
    env.VITE_FIREBASE_PROJECT_ID !== "inniger-32ce2"
  ) {
    throw new Error(
      "[Firebase] Configuração de produção inválida.",
    );
  }

  if (
    env.VITE_FIREBASE_APP_CHECK_ENABLED !== "true"
  ) {
    throw new Error(
      "[Firebase] App Check obrigatório em produção.",
    );
  }
}

/* =========================================================
   CONFIGURAÇÃO DO FIREBASE
========================================================= */

const firebaseConfig: FirebaseOptions = {
  apiKey: validarVariavel(
    "VITE_FIREBASE_API_KEY",
    env.VITE_FIREBASE_API_KEY,
  ),

  authDomain: validarVariavel(
    "VITE_FIREBASE_AUTH_DOMAIN",
    env.VITE_FIREBASE_AUTH_DOMAIN,
  ),

  projectId: validarVariavel(
    "VITE_FIREBASE_PROJECT_ID",
    env.VITE_FIREBASE_PROJECT_ID,
  ),

  storageBucket: validarVariavel(
    "VITE_FIREBASE_STORAGE_BUCKET",
    env.VITE_FIREBASE_STORAGE_BUCKET,
  ),

  messagingSenderId: validarVariavel(
    "VITE_FIREBASE_MESSAGING_SENDER_ID",
    env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  ),

  appId: validarVariavel(
    "VITE_FIREBASE_APP_ID",
    env.VITE_FIREBASE_APP_ID,
  ),
};

/* =========================================================
   CONFIGURAÇÃO DA REGIÃO
========================================================= */

const regiaoFunctions = validarVariavel(
  "VITE_FIREBASE_FUNCTIONS_REGION",
  env.VITE_FIREBASE_FUNCTIONS_REGION,
);

if (regiaoFunctions !== "southamerica-east1") {
  throw new Error(
    "[Firebase] Região das Cloud Functions inválida.",
  );
}

/* =========================================================
   CONFIGURAÇÃO DA API
========================================================= */

const apiBaseUrl = validarVariavel(
  "VITE_API_BASE_URL",
  env.VITE_API_BASE_URL,
).replace(/\/+$/, "");

const apiUrlEsperada = usarEmuladores
  ? "http://127.0.0.1:5001/demo-inniger/southamerica-east1"
  : "https://southamerica-east1-inniger-32ce2.cloudfunctions.net";

if (apiBaseUrl !== apiUrlEsperada) {
  throw new Error(
    "[Firebase] URL da API incompatível com o ambiente.",
  );
}

const apiTimeoutMs = Number(
  validarVariavel(
    "VITE_API_TIMEOUT_MS",
    env.VITE_API_TIMEOUT_MS,
  ),
);

if (
  !Number.isSafeInteger(apiTimeoutMs) ||
  apiTimeoutMs < 1000 ||
  apiTimeoutMs > 60000
) {
  throw new Error(
    "[Firebase] Timeout da API inválido.",
  );
}

/* =========================================================
   CONFIGURAÇÃO DO APP CHECK
========================================================= */

const siteKey = ambienteProducao
  ? validarVariavel(
      "VITE_FIREBASE_RECAPTCHA_SITE_KEY",
      env.VITE_FIREBASE_RECAPTCHA_SITE_KEY,
    )
  : null;

/* =========================================================
   CONFIGURAÇÃO DOS EMULADORES
========================================================= */

const configuracaoEmuladores = usarEmuladores
  ? {
      host: validarVariavel(
        "VITE_FIREBASE_EMULATOR_HOST",
        env.VITE_FIREBASE_EMULATOR_HOST,
      ),

      auth: validarPorta(
        "VITE_FIREBASE_AUTH_EMULATOR_PORT",
        env.VITE_FIREBASE_AUTH_EMULATOR_PORT,
      ),

      firestore: validarPorta(
        "VITE_FIREBASE_FIRESTORE_EMULATOR_PORT",
        env.VITE_FIREBASE_FIRESTORE_EMULATOR_PORT,
      ),

      functions: validarPorta(
        "VITE_FIREBASE_FUNCTIONS_EMULATOR_PORT",
        env.VITE_FIREBASE_FUNCTIONS_EMULATOR_PORT,
      ),

      storage: validarPorta(
        "VITE_FIREBASE_STORAGE_EMULATOR_PORT",
        env.VITE_FIREBASE_STORAGE_EMULATOR_PORT,
      ),
    }
  : null;

if (
  configuracaoEmuladores &&
  (
    configuracaoEmuladores.host !== "127.0.0.1" ||
    configuracaoEmuladores.auth !== 9099 ||
    configuracaoEmuladores.firestore !== 8080 ||
    configuracaoEmuladores.functions !== 5001 ||
    configuracaoEmuladores.storage !== 9199
  )
) {
  throw new Error(
    "[Firebase] Configuração dos emuladores incompatível.",
  );
}

/* =========================================================
   INICIALIZAÇÃO DO FIREBASE
========================================================= */

const appExistente = getApps().some(
  (aplicativo) => aplicativo.name === "[DEFAULT]",
);

const app = appExistente
  ? getApp()
  : initializeApp(firebaseConfig);

if (
  app.options.projectId !== firebaseConfig.projectId ||
  app.options.appId !== firebaseConfig.appId ||
  app.options.apiKey !== firebaseConfig.apiKey
) {
  throw new Error(
    "[Firebase] Aplicativo inicializado com configuração incompatível.",
  );
}

/* =========================================================
   INICIALIZAÇÃO DO APP CHECK
========================================================= */

const appCheck: AppCheck | null =
  siteKey !== null
    ? initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(
          siteKey,
        ),

        isTokenAutoRefreshEnabled: true,
      })
    : null;

/* =========================================================
   INICIALIZAÇÃO DOS SERVIÇOS
========================================================= */

const auth = getAuth(app);

const db = getFirestore(app);

const storage = getStorage(app);

const functions = getFunctions(
  app,
  regiaoFunctions,
);

/* =========================================================
   CONEXÃO COM OS EMULADORES
========================================================= */

if (configuracaoEmuladores) {
  const {
    host,
    auth: portaAuth,
    firestore: portaFirestore,
    functions: portaFunctions,
    storage: portaStorage,
  } = configuracaoEmuladores;

  connectAuthEmulator(
    auth,
    `http://${host}:${portaAuth}`,
    {
      disableWarnings: false,
    },
  );

  connectFirestoreEmulator(
    db,
    host,
    portaFirestore,
  );

  connectFunctionsEmulator(
    functions,
    host,
    portaFunctions,
  );

  connectStorageEmulator(
    storage,
    host,
    portaStorage,
  );
}

/* =========================================================
   CONFIGURAÇÕES PÚBLICAS DA APLICAÇÃO
========================================================= */

const configuracaoAplicacao = Object.freeze({
  nome: env.VITE_APP_NAME,

  versao: env.VITE_APP_VERSION,

  ambiente: env.VITE_APP_ENV,

  projectId: firebaseConfig.projectId,

  usarEmuladores,

  regiaoFunctions,

  apiBaseUrl,

  apiTimeoutMs,

  appCheckAtivo: appCheck !== null,
});

/* =========================================================
   DIAGNÓSTICO DE DESENVOLVIMENTO
========================================================= */

if (ambienteDesenvolvimento) {
  console.info("[Inniger] Firebase inicializado.", {
    ambiente: configuracaoAplicacao.ambiente,
    projeto: configuracaoAplicacao.projectId,
    emuladores: usarEmuladores,
    appCheck: configuracaoAplicacao.appCheckAtivo,
  });
}

/* =========================================================
   EXPORTAÇÕES
========================================================= */

export {
  app,
  auth,
  db,
  storage,
  functions,
  appCheck,
  configuracaoAplicacao,
};

export default app;