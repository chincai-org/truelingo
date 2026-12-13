import { describe, expect, it } from "vitest";
import { builtinContentManifest } from "../../src/content/builtin/manifest";
import {
  CEFR_LEVEL_META,
  CEFR_LEVELS,
  cefrLevelMeta,
  collectionLevel,
  JLPT_LEVEL_META,
  jlptLevelMeta,
  levelMeta,
} from "../../src/content/levels";
import type {
  ContentCollection,
  VocabularyLearningItem,
} from "../../src/content/types";

function collection(
  levels: readonly (string | undefined)[],
): ContentCollection {
  const items = levels.map(
    (level, index): VocabularyLearningItem => ({
      id: `item-${index}`,
      languageId: "ja",
      type: "vocabulary",
      collectionId: "test",
      tags: [],
      ...(level === undefined ? {} : { level }),
      data: {
        word: `word-${index}`,
        meanings: ["meaning"],
      },
    }),
  );
  return {
    id: "test",
    languageId: "ja",
    category: "vocabulary",
    name: "Test",
    source: "builtin",
    version: "1.0.0",
    items,
  };
}

describe("collection levels", () => {
  it("returns a level only when every levelled item agrees", () => {
    expect(collectionLevel(collection(["N5", "N5"]))).toBe("N5");
    expect(collectionLevel(collection(["N5", "N4"]))).toBeUndefined();
    expect(collectionLevel(collection([undefined, undefined]))).toBeUndefined();
    expect(collectionLevel(collection(["N5", undefined]))).toBe("N5");
  });

  it("maps JLPT levels to display metadata", () => {
    expect(jlptLevelMeta("N5")?.detail).toBe("Beginner");
    expect(jlptLevelMeta("N1")?.order).toBe(5);
    expect(jlptLevelMeta("n5")).toBeUndefined();
    expect(jlptLevelMeta(undefined)).toBeUndefined();
    expect(Object.keys(JLPT_LEVEL_META)).toEqual([
      "N5",
      "N4",
      "N3",
      "N2",
      "N1",
    ]);
  });

  it("maps CEFR levels to display metadata", () => {
    expect(Object.keys(CEFR_LEVEL_META)).toEqual([...CEFR_LEVELS]);
    expect(cefrLevelMeta("A1")?.detail).toBe("Beginner");
    expect(cefrLevelMeta("C2")?.detail).toBe("Mastery");
    expect(cefrLevelMeta("A1")?.framework).toBe("CEFR");
    expect(cefrLevelMeta("B2")?.order).toBe(4);
    expect(cefrLevelMeta("a1")).toBeUndefined();
    expect(cefrLevelMeta("N5")).toBeUndefined();
    expect(cefrLevelMeta(undefined)).toBeUndefined();
    expect(CEFR_LEVELS.map((level) => CEFR_LEVEL_META[level].order)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
  });

  it("resolves either framework through one level lookup", () => {
    expect(levelMeta("N5")?.framework).toBe("JLPT");
    expect(levelMeta("B1")?.framework).toBe("CEFR");
    expect(levelMeta("beginner")).toBeUndefined();
    expect(levelMeta(undefined)).toBeUndefined();
  });

  it("declares the level on every graded deck in the manifest", () => {
    const decks = builtinContentManifest.collections.filter(
      (collection) =>
        collection.id.startsWith("jlpt-") ||
        /^ru-vocabulary-(a1|a2|b1|b2|c1|c2)$/.test(collection.id),
    );
    expect(decks.map((deck) => deck.id)).toHaveLength(11);
    for (const deck of decks) {
      const meta = levelMeta(deck.level);
      expect(meta?.level).toBe(deck.level);
    }
    expect(levelMeta("ru-vocabulary-core")).toBeUndefined();
    expect(levelMeta("unknown")).toBeUndefined();
  });
});
