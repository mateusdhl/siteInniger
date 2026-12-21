import {
  getApp,
  getApps,
  initializeApp,
} from "firebase-admin/app";

import { getAuth } from "firebase-admin/auth";

import { getFirestore } from "firebase-admin/firestore";

import { getStorage } from "firebase-admin/storage";

import { getAppCheck } from "firebase-admin/app-check";

/* =========================================================
   CONFIGURAÇÃO DO AMBIENTE LOCAL
========================================================= */

const PROJETO_LOCAL = "demo-inniger";

const HOSTS_AUTH_PERMITIDOS = new Set([
  "127.0.0.1:9099",
  "localhost:9099",
  "[::1]:9099",
]);

const HOSTS_FIRESTORE_PERMITIDOS = new Set([
  "127.0.0.1:8080",
  "localhost:8080",
  "[::1]:8080",
]);

/* =========================================================
   IDENTIFICAÇÃO DO AMBIENTE
========================================================= */

const projetoGoogleCloud = process.env.GCLOUD_PROJECT;

const projetoGoogleCloudAlternativo =
  process.env.GOOGLE_CLOUD_PROJECT;

const hostAuth = process.env.FIREBASE_AUTH_EMULATOR_HOST;

const hostFirestore = process.env.FIRESTORE_EMULATOR_HOST;

const functionsEmulator =
  process.env.FUNCTIONS_EMULATOR === "true";

const ambienteLocal =
  functionsEmulator ||
  projetoGoogleCloud === PROJETO_LOCAL ||
  projetoGoogleCloudAlternativo === PROJETO_LOCAL ||
  hostAuth !== undefined ||
  hostFirestore !== undefined;

/* =========================================================
   VALIDAÇÃO DO AMBIENTE LOCAL
========================================================= */

function validarAmbienteLocal(): void {
  if (!ambienteLocal) {
    return;
  }

  /*
   * O Functions Emulator pode utilizar variáveis
   * semelhantes às do ambiente de produção.
   *
   * Fora do Functions Emulator, essas configurações
   * continuam sendo bloqueadas.
   */

  if (
    !functionsEmulator &&
    (
      process.env.NODE_ENV === "production" ||
      process.env.K_SERVICE
    )
  ) {
    throw new Error(
      "Firebase Admin: configuração local detectada em ambiente de produção.",
    );
  }

  /*
   * Mesmo dentro do Functions Emulator, somente
   * o projeto local autorizado pode ser utilizado.
   */

  if (projetoGoogleCloud !== PROJETO_LOCAL) {
    throw new Error(
      "Firebase Admin: projeto local inválido em GCLOUD_PROJECT.",
    );
  }

  /*
   * Impede conflitos entre os identificadores
   * de projeto do Google Cloud.
   */

  if (
    projetoGoogleCloudAlternativo !== undefined &&
    projetoGoogleCloudAlternativo !== PROJETO_LOCAL
  ) {
    throw new Error(
      "Firebase Admin: conflito entre os identificadores de projeto.",
    );
  }

  /*
   * Impede a utilização de servidores externos
   * como emuladores de autenticação.
   */

  if (
    !hostAuth ||
    !HOSTS_AUTH_PERMITIDOS.has(hostAuth)
  ) {
    throw new Error(
      "Firebase Admin: emulador de autenticação inválido ou ausente.",
    );
  }

  /*
   * Impede a utilização de servidores externos
   * como emuladores do Firestore.
   */

  if (
    !hostFirestore ||
    !HOSTS_FIRESTORE_PERMITIDOS.has(hostFirestore)
  ) {
    throw new Error(
      "Firebase Admin: emulador Firestore inválido ou ausente.",
    );
  }
}

/* =========================================================
   INICIALIZAÇÃO DO FIREBASE ADMIN
========================================================= */

validarAmbienteLocal();

const aplicativoPadraoExistente = getApps().some(
  (app) => app.name === "[DEFAULT]",
);

const adminApp = aplicativoPadraoExistente
  ? getApp()
  : ambienteLocal
    ? initializeApp({
        projectId: PROJETO_LOCAL,
      })
    : initializeApp();

/* =========================================================
   VALIDAÇÃO DO PROJETO INICIALIZADO
========================================================= */

if (
  ambienteLocal &&
  adminApp.options.projectId !== PROJETO_LOCAL
) {
  throw new Error(
    "Firebase Admin: o aplicativo inicializado não corresponde ao projeto local autorizado.",
  );
}

/* =========================================================
   FIREBASE AUTHENTICATION
========================================================= */

const adminAuth = getAuth(adminApp);

/* =========================================================
   CLOUD FIRESTORE
========================================================= */

const adminDb = getFirestore(adminApp);

/* =========================================================
   CLOUD STORAGE
========================================================= */

const adminStorage = getStorage(adminApp);

/* =========================================================
   FIREBASE APP CHECK
========================================================= */

const adminAppCheck = getAppCheck(adminApp);

/* =========================================================
   EXPORTAÇÕES
========================================================= */

export {
  adminApp,
  adminAuth,
  adminDb,
  adminStorage,
  adminAppCheck,
};