import { describe, expect, it } from "vitest";
import {
  createContentManager,
  loadStoredContent,
} from "../../src/content/import/manager";
import type { PreparedPackImport } from "../../src/content/import/pack";
import {
  readStoredContent,
  restoreStoredCollections,
} from "../../src/content/import/store";
import { createContentRegistry } from "../../src/content/registry";
import type { ContentCollection, ContentItem } from "../../src/content/types";
import { createMemoryAdapter } from "../../src/storage/memory";

const ITEM_COUNT = 5_000;
const NOW = "2026-12-11T00:00:00.000Z";

function largeCollection(): ContentCollection {
  const items: ContentItem[] = [];
  for (let index = 0; index < ITEM_COUNT; index += 1) {
    const word = `word-${String(index).padStart(5, "0")}`;
    items.push({
      id: `large-pack:item:${String(index).padStart(5, "0")}`,
      collectionId: "large-pack",
      languageId: "ja",
      type: "vocabulary",
      tags: ["large", "benchmark"],
      data: {
        word,
        reading: word,
        readings: [word],
        meanings: [`meaning of ${word}`],
      },
    });
  }
  return {
    id: "large-pack",
    languageId: "ja",
    category: "vocabulary",
    name: "Large imported pack",
    source: "imported",
    version: "1.0.0",
    license: "CC0-1.0",
    items,
  };
}

function largePack(): PreparedPackImport {
  return {
    kind: "pack",
    pack: {
      id: "large-pack",
      name: "Large imported pack",
      version: "1.0.0",
      license: "CC0-1.0",
    },
    collections: [largeCollection()],
    assets: [],
  };
}

describe("large imported content packs", () => {
  it("installs and restores 5,000 items within the performance budget", async () => {
    const storage = createMemoryAdapter();
    const registry = createContentRegistry();
    const manager = createContentManager(storage, registry, {
      now: () => new Date(NOW),
    });

    const installStart = performance.now();
    await manager.install(largePack(), "replace");
    const installMs = performance.now() - installStart;

    const restoreStart = performance.now();
    const snapshot = await readStoredContent(storage);
    const restored = restoreStoredCollections(snapshot);
    const restoreMs = performance.now() - restoreStart;

    const reloaded = createContentRegistry();
    await loadStoredContent(storage, reloaded);

    if (process.env.BENCH === "1") {
      console.info(
        `large pack: install ${installMs.toFixed(1)} ms, restore ${restoreMs.toFixed(1)} ms`,
      );
    }

    expect(registry.itemCount()).toBe(ITEM_COUNT);
    expect(restored.failures).toEqual([]);
    expect(restored.collections[0]?.collection.items).toHaveLength(ITEM_COUNT);
    expect(reloaded.itemCount()).toBe(ITEM_COUNT);
    expect(installMs).toBeLessThan(15_000);
    expect(restoreMs).toBeLessThan(15_000);
  });
});
