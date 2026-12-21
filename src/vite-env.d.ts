/// <reference types="vite/client" />

/* =========================================================
   INNIGER - VARIÁVEIS DE AMBIENTE
========================================================= */

interface ViteTypeOptions {
  strictImportMetaEnv: unknown;
}

interface ImportMetaEnv {
  /* =======================================================
     CONFIGURAÇÕES DA APLICAÇÃO
  ======================================================= */

  readonly VITE_APP_NAME: string;
  readonly VITE_APP_ENV: "development" | "production";
  readonly VITE_APP_VERSION: string;

  /* =======================================================
     FIREBASE
  ======================================================= */

  readonly VITE_FIREBASE_API_KEY: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN: string;
  readonly VITE_FIREBASE_PROJECT_ID: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID: string;
  readonly VITE_FIREBASE_APP_ID: string;

  /* =======================================================
     FIREBASE EMULATORS
  ======================================================= */

  readonly VITE_USE_FIREBASE_EMULATORS: "true" | "false";

  readonly VITE_FIREBASE_EMULATOR_HOST?: string;

  readonly VITE_FIREBASE_AUTH_EMULATOR_PORT?: string;
  readonly VITE_FIREBASE_FUNCTIONS_EMULATOR_PORT?: string;
  readonly VITE_FIREBASE_FIRESTORE_EMULATOR_PORT?: string;
  readonly VITE_FIREBASE_STORAGE_EMULATOR_PORT?: string;

  /* =======================================================
     FIREBASE APP CHECK
  ======================================================= */

  readonly VITE_FIREBASE_APP_CHECK_ENABLED?: "true" | "false";

  readonly VITE_FIREBASE_RECAPTCHA_SITE_KEY?: string;

  /* =======================================================
     FIREBASE FUNCTIONS
  ======================================================= */

  readonly VITE_FIREBASE_FUNCTIONS_REGION: string;

  /* =======================================================
     BACKEND API
  ======================================================= */

  readonly VITE_API_BASE_URL: string;
  readonly VITE_API_TIMEOUT_MS: string;
}

/* =========================================================
   IMPORT META
========================================================= */

interface ImportMeta {
  readonly env: ImportMetaEnv;
}