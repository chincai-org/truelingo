import { readdir } from "node:fs/promises";
import { join, relative } from "node:path";
import { createServer } from "vite";

async function collectFiles(directory) {
  const files = [];
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(path)));
    } else if (entry.isFile()) {
      files.push(relative("public", path).split("\\").join("/"));
    }
  }
  return files;
}

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  appType: "custom",
  logLevel: "error",
  server: { middlewareMode: true },
});

let failed = false;

try {
  const knownMediaPaths = new Set(await collectFiles("public"));
  const { loadBuiltinContent } = await server.ssrLoadModule(
    "/src/content/builtin/index.ts",
  );
  const result = await loadBuiltinContent({ knownMediaPaths });

  console.log(
    `Validated content manifest: ${result.manifest.collections.length} collection(s).`,
  );

  for (const collectionId of result.loadedCollectionIds) {
    const collection = result.registry.get(collectionId);
    console.log(
      `  ok ${collectionId} (${collection?.items.length ?? 0} item(s))`,
    );
  }

  for (const failure of result.failures) {
    failed = true;
    console.error(`  fail ${failure.collectionId}: ${failure.message}`);
    for (const issue of failure.issues ?? []) {
      console.error(`       ${issue.path}: ${issue.message}`);
    }
  }
} catch (error) {
  failed = true;
  console.error(error instanceof Error ? error.message : String(error));
} finally {
  await server.close();
}

if (failed) {
  process.exitCode = 1;
}
