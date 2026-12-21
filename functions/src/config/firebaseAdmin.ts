import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { getAppCheck } from "firebase-admin/app-check";

/* =========================================================
   INNIGER - FIREBASE ADMIN SDK

   Ambiente local (emulador): o projeto precisa ser
   `demo-*` (o prefixo garante que nenhum recurso real seja
   acessado) e os emuladores de Auth e Firestore precisam
   apontar para a máquina local.

   Produção: credenciais e projeto vêm do próprio Cloud
   Functions (Application Default Credentials).
========================================================= */

const PROJETO_LOCAL_PADRAO = "demo-inniger";
const HOSTS_LOCAIS = /^(127\.0\.0\.1|localhost|\[::1\]):\d{2,5}$/;

const projeto = process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT;
const hostAuth = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const hostFirestore = process.env.FIRESTORE_EMULATOR_HOST;
const functionsEmulator = process.env.FUNCTIONS_EMULATOR === "true";

const ambienteLocal =
  functionsEmulator ||
  hostAuth !== undefined ||
  hostFirestore !== undefined ||
  (projeto?.startsWith("demo-") ?? false);

function validarAmbienteLocal(): string | null {
  if (!ambienteLocal) return null;
  const projetoLocal = projeto ?? PROJETO_LOCAL_PADRAO;
  if (!projetoLocal.startsWith("demo-")) {
    throw new Error(`Firebase Admin: emuladores detectados com o projeto "${projetoLocal}". Use um projeto demo-* (ex.: ${PROJETO_LOCAL_PADRAO}) para nunca acessar dados reais.`);
  }
  if (!hostFirestore || !HOSTS_LOCAIS.test(hostFirestore)) {
    throw new Error("Firebase Admin: FIRESTORE_EMULATOR_HOST ausente ou não local. Inicie com `firebase emulators:start`.");
  }
  if (hostAuth !== undefined && !HOSTS_LOCAIS.test(hostAuth)) {
    throw new Error("Firebase Admin: FIREBASE_AUTH_EMULATOR_HOST precisa apontar para a máquina local.");
  }
  return projetoLocal;
}

const projetoLocal = validarAmbienteLocal();

const adminApp = getApps().some((app) => app.name === "[DEFAULT]")
  ? getApp()
  : projetoLocal
    ? initializeApp({ projectId: projetoLocal, storageBucket: `${projetoLocal}.appspot.com` })
    : initializeApp();

if (projetoLocal && adminApp.options.projectId !== projetoLocal) {
  throw new Error("Firebase Admin: o aplicativo inicializado não corresponde ao projeto local autorizado.");
}

const adminAuth = getAuth(adminApp);
const adminDb = getFirestore(adminApp);
adminDb.settings({ ignoreUndefinedProperties: true });
const adminStorage = getStorage(adminApp);
const adminAppCheck = getAppCheck(adminApp);

export { adminApp, adminAuth, adminDb, adminStorage, adminAppCheck };
