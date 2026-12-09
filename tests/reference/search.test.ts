import { describe, expect, it } from "vitest";
import { loadBuiltinContent } from "../../src/content/builtin";
import { createContentRegistry } from "../../src/content/registry";
import type { ContentCollection, ContentItem } from "../../src/content/types";
import { japaneseLanguage } from "../../src/languages";
import {
  createReferenceIndex,
  referenceIndex,
  searchReferences,
} from "../../src/reference/search";

async function index() {
  const { registry } = await loadBuiltinContent();
  return createReferenceIndex(registry, japaneseLanguage);
}

function vocabulary(
  collectionId: string,
  itemId: string,
  word: string,
): ContentCollection {
  const item: ContentItem = {
    id: itemId,
    collectionId,
    languageId: "ja",
    type: "vocabulary",
    tags: ["test"],
    data: {
      word,
      reading: word,
      readings: [word],
      meanings: [word],
    },
  };
  return {
    id: collectionId,
    languageId: "ja",
    category: "vocabulary",
    name: collectionId,
    source: "imported",
    version: "1.0.0",
    items: [item],
  };
}

describe("local reference search", () => {
  it("caches the index until the registry changes", () => {
    const registry = createContentRegistry();
    registry.register(vocabulary("first", "first:0001", "猫"));

    const first = referenceIndex(registry, japaneseLanguage);
    const again = referenceIndex(registry, japaneseLanguage);
    expect(again).toBe(first);

    registry.register(vocabulary("second", "second:0001", "犬"));
    const updated = referenceIndex(registry, japaneseLanguage);
    expect(updated).not.toBe(first);
    expect(updated).toHaveLength(2);
  });

  it("finds kanji by English meaning and katakana reading", async () => {
    const entries = await index();

    const byMeaning = searchReferences(entries, japaneseLanguage, {
      query: "station",
      category: "kanji",
    });
    const byKatakana = searchReferences(entries, japaneseLanguage, {
      query: "エキ",
      category: "kanji",
    });

    expect(byMeaning.entries[0]?.primary).toBe("駅");
    expect(byKatakana.entries[0]?.primary).toBe("駅");
  });

  it("finds kana by romaji and folds hiragana and katakana", async () => {
    const entries = await index();

    const forA = searchReferences(entries, japaneseLanguage, {
      query: "a",
      category: "kana",
    });
    const forKatakana = searchReferences(entries, japaneseLanguage, {
      query: "ア",
      category: "kana",
    });

    expect(forA.entries.some((entry) => entry.primary === "あ")).toBe(true);
    expect(forKatakana.entries.some((entry) => entry.primary === "あ")).toBe(
      true,
    );
  });

  it("filters by category and reports truncated results", async () => {
    const entries = await index();

    const grammar = searchReferences(entries, japaneseLanguage, {
      query: "",
      category: "grammar",
      limit: 2,
    });

    expect(grammar.total).toBe(14);
    expect(grammar.entries).toHaveLength(2);
    expect(grammar.truncated).toBe(true);
    expect(
      grammar.entries.every((entry) => entry.item.type === "grammar"),
    ).toBe(true);
  });

  it("scores exact primary matches ahead of substring matches", async () => {
    const entries = await index();

    const result = searchReferences(entries, japaneseLanguage, {
      query: "雨",
      category: "kanji",
    });

    expect(result.entries[0]?.primary).toBe("雨");
  });

  it("returns no entries for an unmatched query", async () => {
    const entries = await index();

    const result = searchReferences(entries, japaneseLanguage, {
      query: "definitely-not-installed",
    });

    expect(result.entries).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.truncated).toBe(false);
  });
});
