import { describe, expect, it } from "vitest";
import { hiraganaVowelsCollection } from "../../src/content/builtin/hiragana-vowels";
import {
  ContentRegistrationError,
  createContentRegistry,
} from "../../src/content/registry";
import type { ContentCollection } from "../../src/content/types";

function makeCollection(id: string, itemId: string): ContentCollection {
  return {
    id,
    languageId: "ja",
    category: "kana",
    name: id,
    source: "builtin",
    version: "1.0.0",
    items: [
      {
        id: itemId,
        languageId: "ja",
        type: "kana",
        collectionId: id,
        tags: [],
        data: { character: "あ", romaji: ["a"], script: "hiragana" },
      },
    ],
  };
}

describe("content registry", () => {
  it("registers the built-in collection and counts items", () => {
    const registry = createContentRegistry();
    registry.register(hiraganaVowelsCollection);

    expect(registry.list()).toHaveLength(1);
    expect(registry.get("ja-kana-hiragana-vowels")).toBe(
      hiraganaVowelsCollection,
    );
    expect(registry.itemCount()).toBe(5);
  });

  it("rejects duplicate collection IDs", () => {
    const registry = createContentRegistry();
    registry.register(makeCollection("a", "item-a"));

    expect(() => registry.register(makeCollection("a", "item-b"))).toThrow(
      ContentRegistrationError,
    );
  });

  it("rejects duplicate item IDs across collections", () => {
    const registry = createContentRegistry();
    registry.register(makeCollection("a", "shared"));

    expect(() => registry.register(makeCollection("b", "shared"))).toThrow(
      /already registered/,
    );
  });

  it("rejects duplicate item IDs inside one collection", () => {
    const registry = createContentRegistry();
    const collection = makeCollection("a", "item-a");
    const [item] = collection.items;
    if (item === undefined) {
      throw new Error("Test fixture is missing its item.");
    }

    expect(() =>
      registry.register({ ...collection, items: [item, item] }),
    ).toThrow(/already registered/);
  });

  it("rejects items that reference a different collection", () => {
    const registry = createContentRegistry();
    const collection = makeCollection("a", "item-a");
    const [item] = collection.items;
    if (item === undefined) {
      throw new Error("Test fixture is missing its item.");
    }

    const invalid: ContentCollection = {
      ...collection,
      items: [{ ...item, collectionId: "b" }],
    };

    expect(() => registry.register(invalid)).toThrow(/does not belong/);
  });

  it("rejects items whose language differs from the collection", () => {
    const registry = createContentRegistry();
    const collection = makeCollection("a", "item-a");
    const [item] = collection.items;
    if (item === undefined) {
      throw new Error("Test fixture is missing its item.");
    }

    expect(() =>
      registry.register({
        ...collection,
        items: [{ ...item, languageId: "fr" }],
      }),
    ).toThrow(/does not match collection language/);
  });

  it("rejects items whose type differs from the collection category", () => {
    const registry = createContentRegistry();
    const collection = makeCollection("a", "item-a");
    const [item] = collection.items;
    if (item === undefined) {
      throw new Error("Test fixture is missing its item.");
    }

    expect(() =>
      registry.register({
        ...collection,
        items: [
          {
            id: item.id,
            languageId: item.languageId,
            type: "kanji",
            collectionId: item.collectionId,
            tags: [],
            data: {
              character: "駅",
              onyomi: ["エキ"],
              kunyomi: [],
              meanings: ["station"],
            },
          },
        ],
      }),
    ).toThrow(/does not match collection category/);
  });

  it("looks up items by ID and by collection", () => {
    const registry = createContentRegistry();
    registry.register(hiraganaVowelsCollection);

    expect(registry.getItem("ja:kana:hiragana:vowel:0001")?.data).toMatchObject(
      { character: "あ", romaji: ["a"] },
    );
    expect(registry.getItem("missing")).toBeUndefined();
    expect(registry.listItems("ja-kana-hiragana-vowels")).toHaveLength(5);
    expect(registry.listItems("missing")).toEqual([]);
    expect(
      registry.listItems("ja-kana-hiragana-vowels", { level: "beginner" }),
    ).toHaveLength(5);
    expect(
      registry.listItems("ja-kana-hiragana-vowels", { level: "advanced" }),
    ).toHaveLength(0);
    expect(
      registry.listItems("ja-kana-hiragana-vowels", { tag: "vowels" }),
    ).toHaveLength(5);
    expect(
      registry.listItems("ja-kana-hiragana-vowels", { type: "kanji" }),
    ).toHaveLength(0);
  });

  it("filters collections by metadata and item fields", () => {
    const registry = createContentRegistry();
    registry.register(hiraganaVowelsCollection);

    expect(registry.list({ languageId: "ja" })).toHaveLength(1);
    expect(registry.list({ languageId: "fr" })).toHaveLength(0);
    expect(registry.list({ category: "kana" })).toHaveLength(1);
    expect(registry.list({ category: "kanji" })).toHaveLength(0);
    expect(registry.list({ level: "beginner" })).toHaveLength(1);
    expect(registry.list({ level: "advanced" })).toHaveLength(0);
    expect(registry.list({ tag: "vowels" })).toHaveLength(1);
    expect(registry.list({ tag: "missing" })).toHaveLength(0);
    expect(registry.list({ type: "kana" })).toHaveLength(1);
    expect(registry.list({ type: "kanji" })).toHaveLength(0);
  });
});

describe("content registry removal", () => {
  it("removes a collection and its items", () => {
    const registry = createContentRegistry();
    registry.register(makeCollection("a", "item-a"));

    registry.remove("a");

    expect(registry.get("a")).toBeUndefined();
    expect(registry.getItem("item-a")).toBeUndefined();
    expect(registry.itemCount()).toBe(0);
  });

  it("keeps other collections intact", () => {
    const registry = createContentRegistry();
    registry.register(makeCollection("a", "item-a"));
    registry.register(makeCollection("b", "item-b"));

    registry.remove("a");

    expect(registry.getItem("item-b")?.collectionId).toBe("b");
    expect(registry.itemCount()).toBe(1);
  });
});
