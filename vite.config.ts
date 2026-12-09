import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

import { serviceWorkerPlugin } from "./scripts/sw-plugin.ts";

const packageJson = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as { version: string };

const buildTimestamp = new Date().toISOString();
const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ mode }) => ({
  // A relative base keeps the build valid at the domain root, in a GitHub
  // Pages repository subpath, and when the files are served from any folder.
  base: process.env.VITE_BASE ?? "./",
  root: projectRoot,
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
    __BUILD_TIMESTAMP__: JSON.stringify(buildTimestamp),
    __BUILD_MODE__: JSON.stringify(mode),
  },
  build: {
    target: "es2020",
    sourcemap: true,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        entryFileNames: "assets/[name]-[hash].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
  plugins: [serviceWorkerPlugin()],
}));
