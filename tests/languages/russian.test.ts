import { describe, expect, it } from "vitest";
import type { VocabularyLearningItem } from "../../src/content/types";
import { russianLanguage } from "../../src/languages/russian";
import { russianSpeechText } from "../../src/languages/russian/speech";
import {
  displayRussianReading,
  foldRussianForSearch,
  normalizeRussianInput,
  stripStress,
} from "../../src/languages/russian/text";

const STRESSED = "молоко\u0301";

function vocabulary(
  data: VocabularyLearningItem["data"],
): VocabularyLearningItem {
  return {
    id: "ru:vocabulary:0001",
    languageId: "ru",
    type: "vocabulary",
    collectionId: "ru-vocabulary",
    tags: [],
    data,
  };
}

describe("normalizeRussianInput", () => {
  it("folds case, ё, and stress marks so one answer covers all spellings", () => {
    const expected = "молоко";
    expect(normalizeRussianInput("МОЛОКО")).toBe(expected);
    expect(normalizeRussianInput(STRESSED)).toBe(expected);
    expect(normalizeRussianInput("  молоко\n")).toBe(expected);
  });

  it("treats ё and е as the same letter", () => {
    expect(normalizeRussianInput("ёлка")).toBe(normalizeRussianInput("елка"));
  });

  it("keeps different words different", () => {
    // Stress is display-only, so it never makes two spellings different words.
    expect(normalizeRussianInput("молоко\u0301")).toBe(
      normalizeRussianInput("молоко"),
    );
    expect(normalizeRussianInput("дом")).not.toBe(normalizeRussianInput("том"));
    expect(normalizeRussianInput("кот")).not.toBe(normalizeRussianInput("код"));
  });
});

describe("stripStress", () => {
  it("removes the combining acute eSpeak misreads as a new stress position", () => {
    expect(stripStress(STRESSED)).toBe("молоко");
    expect(stripStress("Москва\u0301")).toBe("Москва");
    expect(stripStress("замок")).toBe("замок");
  });
});

describe("displayRussianReading", () => {
  it("keeps ё and stress marks for the learner", () => {
    expect(displayRussianReading(STRESSED)).toBe(STRESSED);
    expect(displayRussianReading("  ёлка ")).toBe("ёлка");
  });
});

describe("foldRussianForSearch", () => {
  it("folds punctuation and case for local search", () => {
    expect(foldRussianForSearch("Привет, мир!")).toBe("привет мир");
    expect(foldRussianForSearch(STRESSED)).toBe("молоко");
  });
});

describe("russianLanguage.checkAnswer", () => {
  it("accepts a stress-free answer for a stress-marked word", () => {
    const result = russianLanguage.checkAnswer(STRESSED, [STRESSED]);
    expect(result.correct).toBe(true);
    expect(result.matchedAnswer).toBe(STRESSED);
  });

  it("accepts Cyrillic typed with the wrong case", () => {
    expect(
      russianLanguage.checkAnswer("ЗДРАВСТВУЙТЕ", ["здравствуйте"]).correct,
    ).toBe(true);
  });

  it("rejects a different word", () => {
    expect(russianLanguage.checkAnswer("дом", ["том"]).correct).toBe(false);
  });

  it("rejects an empty answer", () => {
    expect(russianLanguage.checkAnswer("   ", ["дом"]).correct).toBe(false);
  });
});

describe("russianSpeechText", () => {
  it("speaks the word itself with stress marks stripped", () => {
    expect(
      russianSpeechText(vocabulary({ word: STRESSED, meanings: ["milk"] })),
    ).toBe("молоко");
  });

  it("ignores content with no Cyrillic to say", () => {
    expect(
      russianSpeechText(vocabulary({ word: "", meanings: ["empty"] })),
    ).toBeUndefined();
    expect(
      russianSpeechText(vocabulary({ word: "hello", meanings: ["hello"] })),
    ).toBeUndefined();
  });
});

describe("russianLanguage identity", () => {
  it("reports Russian metadata without Japanese capabilities", () => {
    expect(russianLanguage.id).toBe("ru");
    expect(russianLanguage.nativeName).toBe("Русский");
    expect(russianLanguage.capabilities.writingSystems).toEqual(["cyrillic"]);
    expect(russianLanguage.capabilities.conjugation).toBeUndefined();
    expect(russianLanguage.capabilities.furigana).toBeUndefined();
    expect(russianLanguage.convertInput).toBeUndefined();
  });
});
