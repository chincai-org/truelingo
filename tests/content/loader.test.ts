import { describe, expect, it } from "vitest";
import { type ContentSource, loadContent } from "../../src/content/loader";
import {
  CONTENT_MANIFEST_VERSION,
  type ContentManifest,
  type ContentManifestEntry,
} from "../../src/content/types";
import { ContentValidationError } from "../../src/content/validation";

function entry(
  overrides: Partial<ContentManifestEntry> = {},
): ContentManifestEntry {
  return {
    id: "ja-kana-hiragana-vowels",
    languageId: "ja",
    category: "kana",
    name: "Hiragana Vowels",
    version: "1.0.0",
    contentPath: "builtin/hiragana-vowels",
    itemCount: 1,
    ...overrides,
  };
}

function manifest(entries: readonly ContentManifestEntry[]): ContentManifest {
  return { version: CONTENT_MANIFEST_VERSION, collections: entries };
}

function collection(overrides: Record<string, unknown> = {}) {
  return {
    id: "ja-kana-hiragana-vowels",
    languageId: "ja",
    category: "kana",
    name: "Hiragana Vowels",
    source: "builtin",
    version: "1.0.0",
    items: [
      {
        id: "ja:kana:hiragana:vowel:0001",
        languageId: "ja",
        type: "kana",
        collectionId: "ja-kana-hiragana-vowels",
        tags: [],
        data: { character: "あ", romaji: ["a"], script: "hiragana" },
      },
    ],
    ...overrides,
  };
}

function source(
  entries: readonly ContentManifestEntry[],
  load: ContentSource["load"],
): ContentSource {
  return { manifest: manifest(entries), load };
}

describe("content loader", () => {
  it("loads valid collections into the registry", async () => {
    const result = await loadContent(
      source([entry()], async () => collection()),
    );

    expect(result.failures).toEqual([]);
    expect(result.loadedCollectionIds).toEqual(["ja-kana-hiragana-vowels"]);
    expect(result.registry.itemCount()).toBe(1);
    expect(result.registry.get("ja-kana-hiragana-vowels")?.name).toBe(
      "Hiragana Vowels",
    );
  });

  it("reports missing content and keeps loading other collections", async () => {
    const second = entry({
      id: "ja-kana-katakana-vowels",
      name: "Katakana Vowels",
      contentPath: "builtin/katakana-vowels",
    });
    const result = await loadContent(
      source([entry(), second], async (manifestEntry) => {
        if (manifestEntry.id === "ja-kana-hiragana-vowels") {
          throw new Error("chunk failed to load");
        }
        return collection({
          id: manifestEntry.id,
          name: manifestEntry.name,
          items: [
            {
              id: "ja:kana:katakana:vowel:0001",
              languageId: "ja",
              type: "kana",
              collectionId: manifestEntry.id,
              tags: [],
              data: {
                character: "ア",
                romaji: ["a"],
                script: "katakana",
              },
            },
          ],
        });
      }),
    );

    expect(result.loadedCollectionIds).toEqual(["ja-kana-katakana-vowels"]);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.collectionId).toBe("ja-kana-hiragana-vowels");
    expect(result.failures[0]?.message).toContain("chunk failed to load");
    expect(result.registry.itemCount()).toBe(1);
  });

  it("checks media references against known media paths", async () => {
    const result = await loadContent(
      source([entry()], async () =>
        collection({
          items: [
            {
              id: "ja:kana:hiragana:vowel:0001",
              languageId: "ja",
              type: "kana",
              collectionId: "ja-kana-hiragana-vowels",
              tags: [],
              media: [{ path: "media/audio/a.mp3", kind: "audio" }],
              data: { character: "あ", romaji: ["a"], script: "hiragana" },
            },
          ],
        }),
      ),
      { knownMediaPaths: new Set(["media/audio/b.mp3"]) },
    );

    expect(result.loadedCollectionIds).toEqual([]);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.message).toContain("missing media");
  });

  it("reports invalid collections without blocking valid ones", async () => {
    const result = await loadContent(
      source([entry()], async () => collection({ items: [{ id: "broken" }] })),
    );

    expect(result.loadedCollectionIds).toEqual([]);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.issues?.length).toBeGreaterThan(0);
    expect(result.failures[0]?.message).toContain("Content validation failed");
  });

  it("reports cross-collection duplicate item IDs", async () => {
    const second = entry({
      id: "ja-kana-other",
      name: "Other",
      contentPath: "builtin/other",
    });
    const result = await loadContent(
      source([entry(), second], async (manifestEntry) =>
        collection({
          id: manifestEntry.id,
          name: manifestEntry.name,
          items: [
            {
              id: "shared-item",
              languageId: "ja",
              type: "kana",
              collectionId: manifestEntry.id,
              tags: [],
              data: { character: "あ", romaji: ["a"], script: "hiragana" },
            },
          ],
        }),
      ),
    );

    expect(result.loadedCollectionIds).toEqual(["ja-kana-hiragana-vowels"]);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.message).toContain("already registered");
  });

  it("accepts related-item references across collections", async () => {
    const second = entry({
      id: "ja-kana-katakana-vowels",
      name: "Katakana Vowels",
      contentPath: "builtin/katakana-vowels",
    });
    const result = await loadContent(
      source([entry(), second], async (manifestEntry) =>
        collection({
          id: manifestEntry.id,
          name: manifestEntry.name,
          items: [
            {
              id:
                manifestEntry.id === "ja-kana-hiragana-vowels"
                  ? "ja:kana:hiragana:vowel:0001"
                  : "ja:kana:katakana:vowel:0001",
              languageId: "ja",
              type: "kana",
              collectionId: manifestEntry.id,
              tags: [],
              relatedItemIds:
                manifestEntry.id === "ja-kana-hiragana-vowels"
                  ? ["ja:kana:katakana:vowel:0001"]
                  : ["ja:kana:hiragana:vowel:0001"],
              data: {
                character:
                  manifestEntry.id === "ja-kana-hiragana-vowels" ? "あ" : "ア",
                romaji: ["a"],
                script:
                  manifestEntry.id === "ja-kana-hiragana-vowels"
                    ? "hiragana"
                    : "katakana",
              },
            },
          ],
        }),
      ),
    );

    expect(result.failures).toEqual([]);
    expect(result.loadedCollectionIds).toEqual([
      "ja-kana-hiragana-vowels",
      "ja-kana-katakana-vowels",
    ]);
  });

  it("rejects collections with unknown related-item references", async () => {
    const result = await loadContent(
      source([entry()], async () =>
        collection({
          items: [
            {
              id: "ja:kana:hiragana:vowel:0001",
              languageId: "ja",
              type: "kana",
              collectionId: "ja-kana-hiragana-vowels",
              tags: [],
              relatedItemIds: ["missing"],
              data: { character: "あ", romaji: ["a"], script: "hiragana" },
            },
          ],
        }),
      ),
    );

    expect(result.loadedCollectionIds).toEqual([]);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.message).toContain("unknown item");
  });

  it("removes collections that depend on a rejected collection", async () => {
    const second = entry({
      id: "ja-kana-katakana-vowels",
      name: "Katakana Vowels",
      contentPath: "builtin/katakana-vowels",
    });
    const result = await loadContent(
      source([entry(), second], async (manifestEntry) => {
        if (manifestEntry.id === "ja-kana-hiragana-vowels") {
          return collection({
            items: [
              {
                id: "ja:kana:hiragana:vowel:0001",
                languageId: "ja",
                type: "kana",
                collectionId: manifestEntry.id,
                tags: [],
                relatedItemIds: ["ja:kana:katakana:vowel:0001"],
                data: { character: "あ", romaji: ["a"], script: "hiragana" },
              },
            ],
          });
        }
        return collection({
          id: manifestEntry.id,
          name: manifestEntry.name,
          items: [
            {
              id: "ja:kana:katakana:vowel:0001",
              languageId: "ja",
              type: "kana",
              collectionId: manifestEntry.id,
              tags: [],
              relatedItemIds: ["missing"],
              data: { character: "ア", romaji: ["a"], script: "katakana" },
            },
          ],
        });
      }),
    );

    expect(result.loadedCollectionIds).toEqual([]);
    expect(result.failures).toHaveLength(2);
  });

  it("times out a stalled collection load", async () => {
    const result = await loadContent(
      source([entry()], () => new Promise(() => {})),
      { timeoutMs: 5 },
    );

    expect(result.loadedCollectionIds).toEqual([]);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.message).toContain("timed out");
  });

  it("rejects an invalid manifest before loading anything", async () => {
    let loadCalls = 0;
    const invalid: ContentSource = {
      manifest: { version: 99, collections: [] },
      async load() {
        loadCalls += 1;
        return collection();
      },
    };

    await expect(loadContent(invalid)).rejects.toBeInstanceOf(
      ContentValidationError,
    );
    expect(loadCalls).toBe(0);
  });
});
