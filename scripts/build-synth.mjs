import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

/**
 * Copies the eSpeak NG WebAssembly engine and a pruned data set into
 * `public/synth/`, which is generated and therefore not committed.
 *
 * Only the requested dictionaries are copied, and the manifest is filtered to
 * match, so `Espeak.availableLanguages()` never advertises a language whose
 * data would 404. Add a language with `SYNTH_LANGUAGES=ja,en,ko npm run build:synth`.
 */
const PACKAGE_SEGMENTS = ["@spelling-creator", "spellophone"];
// Keep this in step with the built-in languages in src/languages/registry.ts.
// Russian ships a large (`ru_dict.gz`, ~4.7 MB) pronunciation dictionary, but
// without it eSpeak NG cannot load the Russian voice at all, so Russian
// pronunciation would fail offline.
const DEFAULT_LANGUAGES = "en,ja,ru";

const root = process.cwd();
const sourceDir = resolve(root, "node_modules", ...PACKAGE_SEGMENTS);
const outputDir = resolve(root, "public/synth");
const dataDir = resolve(outputDir, "espeak-ng-data");

const languages = (process.env.SYNTH_LANGUAGES ?? DEFAULT_LANGUAGES)
  .split(",")
  .map((language) => language.trim())
  .filter((language) => language.length > 0);

if (languages.length === 0) {
  throw new Error("SYNTH_LANGUAGES must name at least one eSpeak NG language.");
}

const manifestPath = resolve(sourceDir, "espeak-ng-data/manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

const missing = languages.filter(
  (language) => manifest.dictionaries[language] === undefined,
);
if (missing.length > 0) {
  throw new Error(`eSpeak NG ships no dictionary for: ${missing.join(", ")}.`);
}

const dictionaries = Object.fromEntries(
  languages.map((language) => [language, manifest.dictionaries[language]]),
);

await rm(outputDir, { recursive: true, force: true });
await mkdir(dataDir, { recursive: true });

await cp(
  resolve(sourceDir, "espeak-ng-data/core.bin.gz"),
  resolve(dataDir, "core.bin.gz"),
);
for (const entry of Object.values(dictionaries)) {
  await cp(
    resolve(sourceDir, "espeak-ng-data", entry.file),
    resolve(dataDir, entry.file),
  );
}
await writeFile(
  resolve(dataDir, "manifest.json"),
  `${JSON.stringify({ ...manifest, dictionaries }, null, 2)}\n`,
);
await cp(
  resolve(sourceDir, "LICENSE"),
  resolve(outputDir, "LICENSE-espeak-ng.txt"),
);

const { version } = JSON.parse(
  await readFile(resolve(sourceDir, "package.json"), "utf8"),
);
await writeFile(
  resolve(outputDir, "SOURCE.txt"),
  [
    `Engine: eSpeak NG ${manifest.espeakVersion} via @spelling-creator/spellophone ${version}`,
    "License: GPL-3.0-or-later (see LICENSE-espeak-ng.txt)",
    "Upstream: https://github.com/espeak-ng/espeak-ng",
    "Package: https://github.com/Spelling-Creator/spellophone",
    `Languages bundled: ${languages.join(", ")}`,
    "",
    "Regenerate with `npm run build:synth`. Do not edit this folder by hand.",
    "",
  ].join("\n"),
);

console.log(
  `eSpeak NG ${manifest.espeakVersion}: ${languages.join(", ")} -> public/synth`,
);
