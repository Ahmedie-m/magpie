/// <reference types="vite/client" />

// Set by vite.config.ts from the demo fixtures' index: 'grafana', 'synthetic', or '' outside demo mode.
interface ImportMetaEnv {
  readonly VITE_FIXTURE_SOURCE: string;
}
