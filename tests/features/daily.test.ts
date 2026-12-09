import { describe, expect, it } from "vitest";
import { createContentRegistry } from "../../src/content/registry";
import type {
  ContentCollection,
  KanjiLearningItem,
  VocabularyLearningItem,
} from "../../src/content/types";
import { dailyHighlight } from "../../src/features/dashboard/daily";

const DAY = 86_400_000;
const START = 1_785_369_600_000; // 2026-08-01T00:00:00Z

function kanjiItem(index: number, character: string): KanjiLearningItem {
  return {
    id: `ja:kanji:test:${String(index).padStart(4, "0")}`,
    languageId: "ja",
    type: "kanji",
    collectionId: "ja-kanji-foundation",
    tags: ["kanji"],
    level: "beginner",
    data: {
      character,
      onyomi: [`オン${index}`],
      kunyomi: [`くん${index}`],
      meanings: [`meaning ${index}`],
    },
  };
}

const kanjiCollection: ContentCollection<KanjiLearningItem> = {
  id: "ja-kanji-foundation",
  languageId: "ja",
  category: "kanji",
  name: "Foundation Kanji",
  source: "builtin",
  version: "1.0.0",
  items: [kanjiItem(1, "日"), kanjiItem(2, "本"), kanjiItem(3, "語")],
};

const wordCollection: ContentCollection<VocabularyLearningItem> = {
  id: "ru-vocabulary-core",
  languageId: "ru",
  category: "vocabulary",
  name: "Russian Core Vocabulary",
  source: "builtin",
  version: "1.0.0",
  items: [
    {
      id: "ru:vocabulary:core:0001",
      languageId: "ru",
      type: "vocabulary",
      collectionId: "ru-vocabulary-core",
      tags: ["core"],
      level: "beginner",
      data: { word: "молоко́", meanings: ["milk"] },
    },
    {
      id: "ru:vocabulary:core:0002",
      languageId: "ru",
      type: "vocabulary",
      collectionId: "ru-vocabulary-core",
      tags: ["core"],
      level: "beginner",
      data: { word: "хлеб", meanings: ["bread"] },
    },
  ],
};

function registry() {
  const content = createContentRegistry();
  content.register(kanjiCollection);
  content.register(wordCollection);
  return content;
}

describe("daily highlight", () => {
  it("highlights a real kanji with its readings for Japanese", () => {
    const highlight = dailyHighlight(registry(), "ja", START);

    expect(highlight?.kind).toBe("kanji");
    if (highlight?.kind !== "kanji") {
      throw new Error("Expected a kanji highlight.");
    }
    expect(kanjiCollection.items).toContainEqual(
      expect.objectContaining({ id: highlight.itemId }),
    );
    expect(highlight.character).toBe("日");
    expect(highlight.readings).toEqual(["オン1", "くん1"]);
    expect(highlight.meanings).toEqual(["meaning 1"]);
  });

  it("highlights a real word with its meaning for Russian", () => {
    const highlight = dailyHighlight(registry(), "ru", START);

    expect(highlight?.kind).toBe("word");
    if (highlight?.kind !== "word") {
      throw new Error("Expected a word highlight.");
    }
    expect(highlight.word).toBe("молоко́");
    expect(highlight.meanings).toEqual(["milk"]);
    expect(highlight.collectionId).toBe("ru-vocabulary-core");
  });

  it("rotates by UTC day and wraps around the collection", () => {
    const content = registry();
    const seen = new Set<string>();
    for (let day = 0; day < wordCollection.items.length; day += 1) {
      const highlight = dailyHighlight(content, "ru", START + day * DAY);
      expect(highlight).toBeDefined();
      seen.add(highlight?.itemId ?? "");
    }

    expect(seen.size).toBe(wordCollection.items.length);
    expect(dailyHighlight(content, "ru", START)?.itemId).toBe(
      dailyHighlight(content, "ru", START + wordCollection.items.length * DAY)
        ?.itemId,
    );
  });

  it("returns nothing for a language without a daily collection", () => {
    expect(dailyHighlight(registry(), "fr", START)).toBeUndefined();
  });

  it("returns nothing when the built-in collection is missing", () => {
    expect(
      dailyHighlight(createContentRegistry(), "ru", START),
    ).toBeUndefined();
  });
});
