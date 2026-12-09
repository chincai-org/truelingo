import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "vite";

const root = process.cwd();
const packageJson = JSON.parse(
  await readFile(resolve(root, "package.json"), "utf8"),
);
const buildTimestamp = new Date().toISOString();

await build({
  configFile: false,
  root,
  base: "./",
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
    __BUILD_TIMESTAMP__: JSON.stringify(buildTimestamp),
    __BUILD_MODE__: JSON.stringify("production"),
    "globalThis.process": "undefined",
    "import.meta.url": "document.baseURI",
    "import.meta.resolve": "undefined",
  },
  build: {
    outDir: "standalone",
    emptyOutDir: true,
    target: "es2019",
    cssCodeSplit: false,
    sourcemap: false,
    assetsInlineLimit: 0,
    // One classic script is the point of this build, so the size hint is noise.
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: resolve(root, "src/entries/standalone.ts"),
      // eSpeak's WebAssembly loader keeps a Node-only branch. It never runs in
      // a browser, so its unresolvable node: import is not a real problem.
      onwarn(warning, warn) {
        if (
          typeof warning.message === "string" &&
          warning.message.includes("node:module")
        ) {
          return;
        }
        warn(warning);
      },
      output: {
        format: "iife",
        name: "TrueLingo",
        codeSplitting: false,
        entryFileNames: "assets/app.js",
        assetFileNames: (assetInfo) => {
          const names = assetInfo.names ?? [];
          if (names.some((name) => name.endsWith(".css"))) {
            return "assets/styles.css";
          }
          return "assets/[name][extname]";
        },
      },
    },
  },
});

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light dark" />
    <meta name="theme-color" content="#1f6f5c" />
    <meta
      name="description"
      content="TrueLingo is a free, local-first language-learning application."
    />
    <link rel="icon" href="./media/brand-mark.svg" type="image/svg+xml" />
    <title>TrueLingo</title>
    <script>
      (() => {
        try {
          const saved = localStorage.getItem("truelingo.theme");
          const dark =
            saved === "dark" ||
            (saved !== "light" &&
              window.matchMedia("(prefers-color-scheme: dark)").matches);
          if (dark) {
            document.documentElement.dataset.theme = "dark";
          }
        } catch {
          // Storage can be blocked on file:// or in private browsing.
        }
      })();
    </script>
    <link rel="stylesheet" href="./assets/styles.css" />
  </head>
  <body>
    <div id="app">
      <main class="boot-screen" role="status" aria-live="polite">
        <p class="boot-screen__brand">TrueLingo</p>
        <p>Loading application…</p>
      </main>
    </div>
    <noscript>
      <p>TrueLingo requires JavaScript to run.</p>
    </noscript>
    <!-- Classic script: no runtime ES module loading, so file:// works. -->
    <script src="./assets/app.js"></script>
  </body>
</html>
`;

const readme = `TrueLingo standalone build
==========================

Open index.html directly in a supported browser (file://). No web server is
required.

- Application code is bundled into assets/app.js as a classic script.
- Built-in learning content is bundled into the same script.
- No runtime fetch() of local JSON is used.
- A Service Worker is not used in standalone mode.
- Persistent storage depends on the browser. If IndexedDB is unavailable,
  TrueLingo uses in-memory storage for the current session and reports that
  limitation in Settings.

Build: ${buildTimestamp}
Version: ${packageJson.version}
`;

await writeFile(resolve(root, "standalone/index.html"), html, "utf8");
await writeFile(resolve(root, "standalone/README.txt"), readme, "utf8");
