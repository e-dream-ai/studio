/// <reference types="vite/client" />

interface ViteTypeOptions {
  strictImportMetaEnv: unknown;
}

interface ImportMetaEnv {
  readonly VITE_BACKEND_URL?: string;
  readonly VITE_SOCKET_URL?: string;
  readonly VITE_COMMIT_REF: string;
  readonly VITE_BRANCH: string;
  readonly VITE_BUILD_DATE: string;
  readonly VITE_BUGSNAG_API_KEY: string;
  readonly VITE_GA_MEASUREMENT_ID: string;
  readonly VITE_GTM_ID: string;
  readonly VITE_FRONTEND_URL: string;
}
