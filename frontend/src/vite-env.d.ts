/// <reference types="vite/client" />

// Type definitions for environment variables used by the app.
interface ImportMetaEnv {
  /** Base URL of the backend API (used from Phase 2 onwards). */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
