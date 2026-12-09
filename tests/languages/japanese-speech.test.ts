import { describe, expect, it } from "vitest";
import type {
  ConjugationLearningItem,
  KanjiLearningItem,
  SentenceLearningItem,
  VocabularyLearningItem,
} from "../../src/content/types";
import {
  displayJapaneseReading,
  japaneseSpeechText,
} from "../../src/languages/japanese/speech";

function vocabulary(
  data: VocabularyLearningItem["data"],
): VocabularyLearningItem {
  return {
    id: "vocab",
    languageId: "ja",
    type: "vocabulary",
    collectionId: "test",
    tags: [],
    data,
  };
}

describe("japaneseSpeechText", () => {
  it("prefers a supplied vocabulary reading over a kanji word", () => {
    expect(
      japaneseSpeechText(
        vocabulary({
          word: "学生",
          reading: "がくせい",
          meanings: ["student"],
        }),
      ),
    ).toBe("がくせい");
  });

  it("rejects a reading that still contains kanji", () => {
    expect(
      japaneseSpeechText(
        vocabulary({
          word: "学生",
          reading: "学生(がくせい)",
          meanings: ["student"],
        }),
      ),
    ).toBeUndefined();
  });

  it("hides speech for kanji text with no reading", () => {
    expect(
      japaneseSpeechText(vocabulary({ word: "学生", meanings: ["student"] })),
    ).toBeUndefined();
  });

  it("speaks kana-only text without a reading", () => {
    expect(
      japaneseSpeechText(vocabulary({ word: "ねこ", meanings: ["cat"] })),
    ).toBe("ねこ");
  });

  it("speaks a kanji's kana reading and never the character", () => {
    const item: KanjiLearningItem = {
      id: "kanji",
      languageId: "ja",
      type: "kanji",
      collectionId: "test",
      tags: [],
      data: {
        character: "大",
        onyomi: ["ダイ", "タイ"],
        kunyomi: ["おお.きい"],
        meanings: ["big"],
      },
    };

    expect(japaneseSpeechText(item)).toBe("ダイ");
  });

  it("hides speech for a kanji with no reading", () => {
    const item: KanjiLearningItem = {
      id: "kanji",
      languageId: "ja",
      type: "kanji",
      collectionId: "test",
      tags: [],
      data: { character: "叱", onyomi: [], kunyomi: [], meanings: ["scold"] },
    };

    expect(japaneseSpeechText(item)).toBeUndefined();
  });

  it("uses sentence and conjugation readings", () => {
    const sentence: SentenceLearningItem = {
      id: "sentence",
      languageId: "ja",
      type: "sentence",
      collectionId: "test",
      tags: [],
      data: {
        text: "私は学生です。",
        reading: "わたしはがくせいです。",
        translation: "I am a student.",
      },
    };
    const conjugation: ConjugationLearningItem = {
      id: "conjugation",
      languageId: "ja",
      type: "conjugation",
      collectionId: "test",
      tags: [],
      data: {
        dictionaryForm: "食べる",
        reading: "たべる",
        meanings: ["to eat"],
        wordClass: "ichidan",
        form: "te",
        formLabel: "Te form",
        value: "食べて",
        valueReading: "たべて",
      },
    };

    expect(japaneseSpeechText(sentence)).toBe("わたしはがくせいです。");
    expect(japaneseSpeechText(conjugation)).toBe("たべて");
  });

  it("strips KANJIDIC okurigana markers for display", () => {
    expect(displayJapaneseReading("おお.きい")).toBe("おおきい");
    expect(displayJapaneseReading("-おお.いに")).toBe("おおいに");
    expect(displayJapaneseReading("おお-")).toBe("おお");
  });
});
