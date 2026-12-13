import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { AVAILABLE_LANGUAGES } from "../../src/languages";

const ROOT = process.cwd();

async function defaultSynthLanguages(): Promise<readonly string[]> {
  const script = await readFile(
    resolve(ROOT, "scripts/build-synth.mjs"),
    "utf8",
  );
  const match = /const DEFAULT_LANGUAGES = "([^"]*)"/u.exec(script);
  expect(match).not.toBeNull();
  return (match?.[1] ?? "")
    .split(",")
    .map((language) => language.trim())
    .filter((language) => language.length > 0);
}

describe("bundled offline voices", () => {
  it("includes every built-in language that eSpeak NG can voice", async () => {
    const languages = await defaultSynthLanguages();
    const manifest = JSON.parse(
      await readFile(
        resolve(
          ROOT,
          "node_modules/@spelling-creator/spellophone/espeak-ng-data/manifest.json",
        ),
        "utf8",
      ),
    ) as { readonly dictionaries: Readonly<Record<string, unknown>> };

    for (const available of AVAILABLE_LANGUAGES) {
      // A language without an eSpeak dictionary cannot be voiced offline, so
      // the build script must not be asked to bundle it.
      if (manifest.dictionaries[available.id] === undefined) {
        continue;
      }
      expect(languages).toContain(available.id);
    }
  });
});
