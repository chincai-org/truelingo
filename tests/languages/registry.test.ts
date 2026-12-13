import { describe, expect, it } from "vitest";
import { loadBuiltinContent } from "../../src/content/builtin";
import type {
  VocabularyItemData,
  VocabularyLearningItem,
} from "../../src/content/types";
import { builtinCourses } from "../../src/courses/builtin";
import { russianCourses } from "../../src/courses/russian";
import {
  AVAILABLE_LANGUAGES,
  DEFAULT_LANGUAGE_ID,
  findLanguage,
} from "../../src/languages/registry";
import { russianLanguage } from "../../src/languages/russian";

describe("language registry", () => {
  it("offers Japanese and Russian", () => {
    expect(AVAILABLE_LANGUAGES.map((language) => language.id)).toEqual([
      "ja",
      "ru",
    ]);
  });

  it("defaults to Japanese", () => {
    expect(DEFAULT_LANGUAGE_ID).toBe("ja");
    expect(findLanguage(undefined).id).toBe("ja");
  });

  it("falls back to the default for an unknown ID", () => {
    expect(findLanguage("xx").id).toBe("ja");
  });

  it("resolves a known ID", () => {
    expect(findLanguage("ru")).toBe(russianLanguage);
  });
});

describe("Russian content", () => {
  it("registers alphabet, numbers, vocabulary, grammar, sentences, and reading", async () => {
    const result = await loadBuiltinContent();
    const ids = result.registry
      .list({ languageId: "ru" })
      .map((collection) => collection.id)
      .sort();

    expect(ids).toEqual([
      "ru-grammar-core",
      "ru-numbers",
      "ru-reading-core",
      "ru-sentences-core",
      "ru-vocabulary-a1",
      "ru-vocabulary-a2",
      "ru-vocabulary-alphabet",
      "ru-vocabulary-b1",
      "ru-vocabulary-b2",
      "ru-vocabulary-c1",
      "ru-vocabulary-c2",
      "ru-vocabulary-core",
    ]);
  });

  it("ships the full Russian course content", async () => {
    const result = await loadBuiltinContent();
    expect(result.registry.listItems("ru-vocabulary-alphabet")).toHaveLength(
      33,
    );
    expect(result.registry.listItems("ru-numbers")).toHaveLength(39);
    expect(result.registry.listItems("ru-vocabulary-core")).toHaveLength(526);
    expect(result.registry.listItems("ru-grammar-core")).toHaveLength(45);
    expect(result.registry.listItems("ru-sentences-core")).toHaveLength(120);
    expect(result.registry.listItems("ru-reading-core")).toHaveLength(12);
  });

  it("ships CEFR vocabulary decks from A1 to C2", async () => {
    const result = await loadBuiltinContent();
    const expected: Readonly<Record<string, number>> = {
      "ru-vocabulary-a1": 481,
      "ru-vocabulary-a2": 478,
      "ru-vocabulary-b1": 763,
      "ru-vocabulary-b2": 1642,
      "ru-vocabulary-c1": 1000,
      "ru-vocabulary-c2": 1000,
    };
    for (const [collectionId, count] of Object.entries(expected)) {
      const items = result.registry.listItems(collectionId);
      expect(items).toHaveLength(count);
      expect(items.every((item) => item.type === "vocabulary")).toBe(true);
    }
  });

  it("marks every Russian item with the Russian language", async () => {
    const result = await loadBuiltinContent();
    for (const collection of result.registry.list({ languageId: "ru" })) {
      for (const item of result.registry.listItems(collection.id)) {
        expect(item.languageId).toBe("ru");
      }
    }
  });

  it("strips stress marks from spoken text but keeps them for display", async () => {
    const result = await loadBuiltinContent();
    const item = result.registry
      .listItems("ru-vocabulary-core")
      .find(
        (entry) =>
          (entry.data as Partial<VocabularyItemData>).word === "молоко́",
      ) as VocabularyLearningItem | undefined;

    if (item === undefined) {
      throw new Error("Expected the Russian word for milk.");
    }
    const spoken = russianLanguage.speechText?.(item);
    expect(spoken).toBe("молоко");
    expect(russianLanguage.displayReading?.("молоко́")).toBe("молоко́");
  });

  it("generates Cyrillic speech for numbers", async () => {
    const result = await loadBuiltinContent();
    const item = result.registry
      .listItems("ru-numbers")
      .find((entry) => entry.id === "ru:counter:number:0003");

    if (item === undefined) {
      throw new Error("Expected the Russian word for two.");
    }
    expect(russianLanguage.speechText?.(item)).toBe("два");
  });

  it("accepts typed answers without stress marks or matching case", async () => {
    const result = await loadBuiltinContent();
    const item = result.registry
      .listItems("ru-vocabulary-core")
      .find(
        (entry) =>
          (entry.data as Partial<VocabularyItemData>).word === "молоко́",
      ) as VocabularyLearningItem | undefined;
    if (item === undefined) {
      throw new Error("Expected the Russian word for milk.");
    }
    const accepted = [item.data.word];
    expect(russianLanguage.checkAnswer("молоко", accepted).correct).toBe(true);
    expect(russianLanguage.checkAnswer("МОЛОКО", accepted).correct).toBe(true);
    expect(russianLanguage.checkAnswer("машина", accepted).correct).toBe(false);
  });
});

describe("Russian courses", () => {
  it("declares the Russian language", () => {
    for (const course of russianCourses) {
      expect(course.languageId).toBe("ru");
    }
  });

  it("only references items that exist in the registry", async () => {
    const result = await loadBuiltinContent();
    const missing: string[] = [];

    for (const course of russianCourses) {
      for (const section of course.sections) {
        for (const lesson of section.lessons) {
          for (const itemId of lesson.itemIds) {
            const item = result.registry.getItem(itemId);
            if (item === undefined) {
              missing.push(`${lesson.id}: ${itemId}`);
              continue;
            }
            expect(item.languageId).toBe("ru");
          }
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it("does not collide with Japanese course IDs", () => {
    const japaneseIds = new Set(
      builtinCourses
        .filter((course) => course.languageId === "ja")
        .map((course) => course.id),
    );
    for (const course of russianCourses) {
      expect(japaneseIds.has(course.id)).toBe(false);
    }
  });
});
