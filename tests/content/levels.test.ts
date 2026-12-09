import { describe, expect, it } from "vitest";
import {
  collectionLevel,
  JLPT_LEVEL_META,
  jlptLevelMeta,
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
});
