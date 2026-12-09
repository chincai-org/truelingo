import { describe, expect, it } from "vitest";
import { loadBuiltinContent } from "../../src/content/builtin";
import { japaneseLanguage } from "../../src/languages";
import { createReferenceIndex } from "../../src/reference/search";

const collectGarbage = (globalThis as { gc?: () => void }).gc;

function heapMegabytes(): number {
  return process.memoryUsage().heapUsed / (1024 * 1024);
}

/**
 * Skipped in the normal suite because it only measures when Node is started
 * with --expose-gc:
 *   NODE_OPTIONS=--expose-gc npx vitest run tests/perf/memory.test.ts
 */
describe.skipIf(collectGarbage === undefined)("content memory budget", () => {
  it("reports the heap needed for all built-in content and the index", async () => {
    collectGarbage?.();
    const baseline = heapMegabytes();

    const { registry } = await loadBuiltinContent();
    collectGarbage?.();
    const loaded = heapMegabytes();

    const indexStart = performance.now();
    const index = createReferenceIndex(registry, japaneseLanguage);
    const indexMs = performance.now() - indexStart;
    collectGarbage?.();
    const indexed = heapMegabytes();

    if (process.env.BENCH === "1") {
      console.info(
        `memory: content ${(loaded - baseline).toFixed(1)} MB, ` +
          `dictionary index ${(indexed - loaded).toFixed(1)} MB, ` +
          `index build ${indexMs.toFixed(1)} ms`,
      );
    }

    expect(registry.itemCount()).toBeGreaterThan(5_000);
    expect(index.length).toBeGreaterThan(5_000);
    expect(index.every((entry) => entry.item.languageId === "ja")).toBe(true);
  });
});
