import { describe, expect, it, vi } from "vitest";
import { createContentCatalog } from "../../src/content/catalog";
import { createLazyContentStore } from "../../src/content/lazy";
import type {
  ContentCollection,
  ContentManifest,
} from "../../src/content/types";
import { validateManifest } from "../../src/content/validation";

function kanaCollection(id: string, languageId: string): ContentCollection {
  return {
    id,
    languageId,
    category: "kana",
    name: `Collection ${id}`,
    source: "builtin",
    version: "1.0.0",
    items: [
      {
        id: `${id}:item:0001`,
        languageId,
        type: "kana",
        collectionId: id,
        tags: ["kana"],
        data: { character: "あ", romaji: ["a"], script: "hiragana" },
      },
    ],
  };
}

const manifest: ContentManifest = {
  version: 1,
  collections: [
    {
      id: "ja-kana-test",
      languageId: "ja",
      category: "kana",
      name: "Collection ja-kana-test",
      version: "1.0.0",
      contentPath: "test/ja",
      itemCount: 1,
    },
    {
      id: "ru-kana-test",
      languageId: "ru",
      category: "kana",
      name: "Collection ru-kana-test",
      version: "1.0.0",
      contentPath: "test/ru",
      itemCount: 1,
    },
  ],
};

describe("createContentCatalog", () => {
  it("lists manifest metadata without loading any collection", () => {
    const load = vi.fn();
    const store = createLazyContentStore({ manifest, load });

    expect(store.catalog.list()).toMatchObject([
      { id: "ja-kana-test", name: "Collection ja-kana-test", itemCount: 1 },
      { id: "ru-kana-test", name: "Collection ru-kana-test", itemCount: 1 },
    ]);
    expect(store.catalog.itemCount("ja")).toBe(1);
    expect(store.catalog.itemCount()).toBe(2);
    expect(load).not.toHaveBeenCalled();
  });

  it("exposes a manifest level without loading the collection", () => {
    const catalog = createContentCatalog(
      validateManifest({
        version: 1,
        collections: [
          {
            id: "jlpt-n5",
            languageId: "ja",
            category: "vocabulary",
            name: "JLPT N5",
            version: "1.0.0",
            contentPath: "test/n5",
            itemCount: 218,
            level: "N5",
          },
          {
            id: "ja-kana-test",
            languageId: "ja",
            category: "kana",
            name: "Kana",
            version: "1.0.0",
            contentPath: "test/kana",
            itemCount: 1,
          },
        ],
      }),
    );

    expect(catalog.entry("jlpt-n5")).toMatchObject({
      level: "N5",
      itemCount: 218,
    });
    expect(catalog.entry("ja-kana-test")?.level).toBeUndefined();
  });
});

describe("createLazyContentStore", () => {
  it("loads a collection only when it is requested", async () => {
    const load = vi.fn(async (entry: { id: string }) =>
      kanaCollection(entry.id, entry.id === "ja-kana-test" ? "ja" : "ru"),
    );
    const store = createLazyContentStore({ manifest, load });

    expect(store.registry.get("ja-kana-test")).toBeUndefined();
    await store.ensure("ja-kana-test");

    expect(store.registry.get("ja-kana-test")?.name).toBe(
      "Collection ja-kana-test",
    );
    expect(load).toHaveBeenCalledTimes(1);
    expect(store.failures()).toEqual([]);
  });

  it("deduplicates concurrent requests for the same collection", async () => {
    const load = vi.fn(async (entry: { id: string }) =>
      kanaCollection(entry.id, "ja"),
    );
    const store = createLazyContentStore({ manifest, load });

    await Promise.all([
      store.ensure("ja-kana-test"),
      store.ensure("ja-kana-test"),
      store.ensure("ja-kana-test"),
    ]);

    expect(load).toHaveBeenCalledTimes(1);
  });

  it("loads only the collections for one language", async () => {
    const load = vi.fn(async (entry: { id: string }) =>
      kanaCollection(entry.id, entry.id === "ja-kana-test" ? "ja" : "ru"),
    );
    const store = createLazyContentStore({ manifest, load });

    await store.ensureLanguage("ru");

    expect(store.registry.get("ru-kana-test")).toBeDefined();
    expect(store.registry.get("ja-kana-test")).toBeUndefined();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("records a failed collection without rejecting", async () => {
    const store = createLazyContentStore({
      manifest,
      load: async () => {
        throw new Error("network down");
      },
    });

    await expect(store.ensure("ja-kana-test")).resolves.toBeUndefined();
    expect(store.failures()).toHaveLength(1);
    expect(store.failures()[0]).toMatchObject({
      collectionId: "ja-kana-test",
      message: expect.stringContaining("network down"),
    });
    expect(store.registry.get("ja-kana-test")).toBeUndefined();
  });

  it("keeps one failure entry per collection across retries", async () => {
    const store = createLazyContentStore({
      manifest,
      load: async () => {
        throw new Error("network down");
      },
    });

    await store.ensure("ja-kana-test");
    await store.ensure("ja-kana-test");

    expect(store.failures()).toHaveLength(1);
  });

  it("ignores unknown collection IDs", async () => {
    const load = vi.fn();
    const store = createLazyContentStore({ manifest, load });

    await store.ensure("missing");

    expect(load).not.toHaveBeenCalled();
    expect(store.failures()).toEqual([]);
  });
});
