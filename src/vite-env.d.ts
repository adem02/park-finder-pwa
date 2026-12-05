/// <reference types="vite/client" />

/** Version de l'app (package.json), injectée par Vite. */
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_DATA_SOURCE?: 'demo' | 'api';
  readonly VITE_API_URL?: string;
  readonly VITE_CANONICAL_ORIGIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
