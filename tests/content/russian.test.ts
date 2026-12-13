import { describe, expect, it } from "vitest";
import { loadBuiltinContent } from "../../src/content/builtin";
import { levelMeta } from "../../src/content/levels";
import type {
  CounterLearningItem,
  GrammarLearningItem,
  ReadingLearningItem,
  SentenceLearningItem,
  VocabularyLearningItem,
} from "../../src/content/types";
import { russianCourses } from "../../src/courses/russian";
import { courseLessons } from "../../src/courses/types";

const RUSSIAN_TOTAL = 6139;

const CEFR_DECKS: Readonly<Record<string, { level: string; count: number }>> = {
  "ru-vocabulary-a1": { level: "A1", count: 481 },
  "ru-vocabulary-a2": { level: "A2", count: 478 },
  "ru-vocabulary-b1": { level: "B1", count: 763 },
  "ru-vocabulary-b2": { level: "B2", count: 1642 },
  "ru-vocabulary-c1": { level: "C1", count: 1000 },
  "ru-vocabulary-c2": { level: "C2", count: 1000 },
};

describe("Russian built-in content", () => {
  it("loads every collection and keeps IDs unique", async () => {
    const { registry, failures } = await loadBuiltinContent();
    expect(failures).toEqual([]);

    const items = registry
      .list({ languageId: "ru" })
      .flatMap((collection) => collection.items);
    expect(items).toHaveLength(RUSSIAN_TOTAL);
    expect(new Set(items.map((item) => item.id)).size).toBe(RUSSIAN_TOTAL);
  });

  it("covers all 33 letters and the number sequence", async () => {
    const { registry } = await loadBuiltinContent();
    const letters = registry.listItems(
      "ru-vocabulary-alphabet",
    ) as readonly VocabularyLearningItem[];
    expect(letters.map((item) => item.data.word)).toEqual([
      "А",
      "Б",
      "В",
      "Г",
      "Д",
      "Е",
      "Ё",
      "Ж",
      "З",
      "И",
      "Й",
      "К",
      "Л",
      "М",
      "Н",
      "О",
      "П",
      "Р",
      "С",
      "Т",
      "У",
      "Ф",
      "Х",
      "Ц",
      "Ч",
      "Ш",
      "Щ",
      "Ъ",
      "Ы",
      "Ь",
      "Э",
      "Ю",
      "Я",
    ]);

    const numbers = registry.listItems(
      "ru-numbers",
    ) as readonly CounterLearningItem[];
    const values = numbers.map((item) => item.data.value);
    expect(new Set(values).size).toBe(values.length);
    expect(values).toEqual(
      expect.arrayContaining([0, 21, 29, 30, 40, 90, 100, 1000]),
    );
  });

  it("keeps vocabulary words unique and non-empty", async () => {
    const { registry } = await loadBuiltinContent();
    const words = (
      registry.listItems(
        "ru-vocabulary-core",
      ) as readonly VocabularyLearningItem[]
    ).map((item) => item.data.word);
    expect(words).toHaveLength(526);
    expect(new Set(words).size).toBe(words.length);
    for (const word of words) {
      expect(word.trim().length).toBeGreaterThan(0);
    }
  });

  it("gives every sentence a usable blank", async () => {
    const { registry } = await loadBuiltinContent();
    const sentences = registry.listItems(
      "ru-sentences-core",
    ) as readonly SentenceLearningItem[];
    expect(sentences).toHaveLength(120);

    for (const sentence of sentences) {
      const blank = sentence.data.blank;
      expect(blank).toBeDefined();
      if (blank === undefined) {
        throw new Error(`Missing blank on ${sentence.id}.`);
      }
      expect(blank.text).toContain("___");
      expect(blank.answer).not.toMatch(/[.,!?…]/u);
    }
  });

  it("gives every grammar point examples and a cloze", async () => {
    const { registry } = await loadBuiltinContent();
    const grammar = registry.listItems(
      "ru-grammar-core",
    ) as readonly GrammarLearningItem[];
    expect(grammar).toHaveLength(45);

    for (const item of grammar) {
      expect(item.data.examples?.length).toBeGreaterThan(0);
      for (const example of item.data.examples ?? []) {
        expect(example.text?.trim().length).toBeGreaterThan(0);
      }
      expect(item.data.cloze?.text).toContain("___");
      expect(item.data.cloze?.answer.trim().length).toBeGreaterThan(0);
    }
  });

  it("keeps every reading answer index valid", async () => {
    const { registry } = await loadBuiltinContent();
    const readings = registry.listItems(
      "ru-reading-core",
    ) as readonly ReadingLearningItem[];
    expect(readings).toHaveLength(12);

    for (const reading of readings) {
      const { choices, answerIndex } = reading.data.question;
      expect(choices.length).toBeGreaterThan(1);
      expect(answerIndex).toBeGreaterThanOrEqual(0);
      expect(answerIndex).toBeLessThan(choices.length);
      expect(new Set(choices).size).toBe(choices.length);
    }
  });

  it("ships CEFR decks with labelled, unique, meaningful words", async () => {
    const { registry } = await loadBuiltinContent();

    for (const [collectionId, expected] of Object.entries(CEFR_DECKS)) {
      const items = registry.listItems(
        collectionId,
      ) as readonly VocabularyLearningItem[];
      expect(items).toHaveLength(expected.count);
      expect(levelMeta(expected.level)?.level).toBe(expected.level);
      expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
      expect(new Set(items.map((item) => item.data.word)).size).toBe(
        items.length,
      );

      for (const item of items) {
        expect(item.level).toBe(expected.level);
        expect(item.data.word.trim().length).toBeGreaterThan(0);
        expect(item.data.meanings.length).toBeGreaterThan(0);
        for (const meaning of item.data.meanings) {
          expect(meaning.trim().length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("places personal pronouns and question words at A1", async () => {
    const { registry } = await loadBuiltinContent();
    const items = registry.listItems(
      "ru-vocabulary-core",
    ) as readonly VocabularyLearningItem[];

    for (const word of ["я", "ты", "он", "кто", "что", "как"]) {
      const item = items.find((candidate) => candidate.data.word === word);
      expect(item?.level).toBe("A1");
    }
  });

  it("keeps beginner words out of the advanced CEFR decks", async () => {
    const { registry } = await loadBuiltinContent();
    const fold = (word: string): string =>
      word
        .normalize("NFC")
        .replace(/\u0301/g, "")
        .toLowerCase()
        .replace(/ё/g, "е");
    const words = (collectionId: string): string[] =>
      registry
        .listItems(collectionId)
        .map((item) => fold((item.data as { word: string }).word));

    const core = new Set(words("ru-vocabulary-core"));
    for (const collectionId of ["ru-vocabulary-c1", "ru-vocabulary-c2"]) {
      expect(words(collectionId).filter((word) => core.has(word))).toEqual([]);
    }
    for (const word of ["быть", "как", "дело", "директор"]) {
      expect(words("ru-vocabulary-c1")).not.toContain(word);
    }
  });

  it("labels every Russian item with a supported CEFR level", async () => {
    const { registry } = await loadBuiltinContent();
    const items = registry
      .list({ languageId: "ru" })
      .flatMap((collection) => collection.items);

    for (const item of items) {
      expect(levelMeta(item.level)?.framework).toBe("CEFR");
    }
  });

  it("builds 65 lessons from items that all belong to Russian", async () => {
    const { registry } = await loadBuiltinContent();
    const lessons = russianCourses.flatMap(courseLessons);
    expect(lessons).toHaveLength(65);

    for (const lesson of lessons) {
      expect(lesson.itemIds.length).toBeGreaterThan(0);
      for (const itemId of lesson.itemIds) {
        expect(registry.getItem(itemId)?.languageId).toBe("ru");
      }
    }
  });
});
