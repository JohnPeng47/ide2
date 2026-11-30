import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, runnerImport, type PreviewServer, type ViteDevServer } from "vite";
import { manualReload } from "./scripts/dev/manual-reload";
import { clientProfiles } from "./scripts/client/profiles";
import type * as DiagramApi from "./src/server/app/vitePlugin";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const DEFAULT_PROJECT_ROOT = ROOT;
const PROJECT_ROOT = path.resolve(process.env.NEW_DIAGRAM_PROJECT_ROOT || DEFAULT_PROJECT_ROOT);
const HTTP_ENABLED = (globalThis as Record<symbol, unknown>)[Symbol.for('new-diagram.http-enabled')] === true;
const DIAGRAMS_DIRECTORY = process.env.NEW_DIAGRAMS_DIR || ".diagrams";
const STORAGE_ROOT = path.resolve(PROJECT_ROOT, DIAGRAMS_DIRECTORY);
const ARTIFACTS = path.join(ROOT, "artifacts") + path.sep;
// ExperimentHome imports this map as source. Other experiment outputs are data.
const EXPERIMENT_MAP = path.join(ARTIFACTS, "experiment-map-2026-11-20");
const PREVIEW_ALLOWED_HOSTS = (process.env.NEW_DIAGRAM_ALLOWED_HOSTS || "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

// Keep the backend and its revision registry out of Node's permanent ESM config cache.
async function attachApi(server: ViteDevServer | PreviewServer) {
  const { module } = await runnerImport<typeof DiagramApi>(path.join(ROOT, "src/server/app/vitePlugin.ts"));
  const api = module.diagramApi(PROJECT_ROOT, DIAGRAMS_DIRECTORY, undefined, ROOT, {
    httpEnabled: HTTP_ENABLED,
    piEnabled: (globalThis as Record<symbol, unknown>)[Symbol.for('new-diagram.pi-enabled')] === true,
    lspEnabled: (globalThis as Record<symbol, unknown>)[Symbol.for('new-diagram.lsp-enabled')] === true
  });
  api.configureServer(server);
}

export default defineConfig(() => ({
  root: ROOT,
  optimizeDeps: {
    entries: ["index.html"]
  },
  server: {
    watch: {
      // These are application data, not source modules. Atomic record writes must
      // not trigger directory rescans or hot reloads of the saving application.
      ignored: (candidate: string) => /[/\\]\.diagrams[^/\\]*(?:[/\\]|$)/.test(candidate)
        || candidate === STORAGE_ROOT || candidate.startsWith(STORAGE_ROOT + path.sep)
        || (candidate.startsWith(ARTIFACTS) && candidate !== EXPERIMENT_MAP && !candidate.startsWith(EXPERIMENT_MAP + path.sep))
    }
  },
  plugins: [
    manualReload(),
    react(),
    clientProfiles.authoring.applicationApi && {
      name: "new-diagram-api",
      configureServer: attachApi,
      configurePreviewServer: attachApi
    }
  ],
  build: {
    outDir: "dist",
    emptyOutDir: true
  },
  preview: PREVIEW_ALLOWED_HOSTS.length
    ? { allowedHosts: PREVIEW_ALLOWED_HOSTS }
    : undefined
}));
