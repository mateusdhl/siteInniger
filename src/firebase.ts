import { initializeApp, getApp, getApps } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { initializeFirestore, connectFirestoreEmulator, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, type Firestore } from "firebase/firestore";
import { getFunctions, connectFunctionsEmulator } from "firebase/functions";
import { initializeAppCheck, ReCaptchaV3Provider, ReCaptchaEnterpriseProvider, type AppCheck } from "firebase/app-check";
import { ambiente } from "./config/ambiente";

/* =========================================================
   INNIGER - INICIALIZAÇÃO DO FIREBASE (CLIENTE)
   O cliente só tem as permissões das regras de segurança;
   nenhuma credencial administrativa existe no navegador.
========================================================= */

const app = getApps().length ? getApp() : initializeApp(ambiente.firebase);

if (app.options.projectId !== ambiente.firebase.projectId) {
  throw new Error("[Firebase] Aplicativo inicializado com outro projeto.");
}

if (ambiente.appCheck.debugToken) {
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = ambiente.appCheck.debugToken;
}

const appCheck: AppCheck | null = ambiente.appCheck.ativo && ambiente.appCheck.siteKey
  ? initializeAppCheck(app, {
      provider: ambiente.appCheck.provedor === "recaptcha_enterprise"
        ? new ReCaptchaEnterpriseProvider(ambiente.appCheck.siteKey)
        : new ReCaptchaV3Provider(ambiente.appCheck.siteKey),
      isTokenAutoRefreshEnabled: true,
    })
  : null;

const auth = getAuth(app);

// Cache local persistente reduz leituras repetidas (custo) entre visitas.
let db: Firestore;
try {
  db = initializeFirestore(app, {
    localCache: ambiente.usarEmuladores ? memoryLocalCache() : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
} catch {
  db = initializeFirestore(app, { localCache: memoryLocalCache() });
}

const functions = getFunctions(app, ambiente.regiaoFunctions);

if (ambiente.emuladores) {
  const { host } = ambiente.emuladores;
  connectAuthEmulator(auth, `http://${host}:${ambiente.emuladores.auth}`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, ambiente.emuladores.firestore);
  connectFunctionsEmulator(functions, host, ambiente.emuladores.functions);
}

/** Compatibilidade com os serviços existentes (apiService, importação). */
const configuracaoAplicacao = Object.freeze({
  nome: ambiente.nomeApp,
  versao: ambiente.versao,
  ambiente: ambiente.desenvolvimento ? "development" : "production",
  projectId: ambiente.firebase.projectId,
  usarEmuladores: ambiente.usarEmuladores,
  regiaoFunctions: ambiente.regiaoFunctions,
  apiBaseUrl: ambiente.apiBaseUrl,
  apiTimeoutMs: ambiente.apiTimeoutMs,
  appCheckAtivo: appCheck !== null,
});

export { app, auth, db, functions, appCheck, configuracaoAplicacao };
export default app;
