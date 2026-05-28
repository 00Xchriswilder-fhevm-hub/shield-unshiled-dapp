/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SAFE_API_KEY?: string;
  /** relayer-web-proxy origin (no path). Default http://localhost:3001 */
  readonly VITE_RELAYER_WEB_ORIGIN?: string;
}
