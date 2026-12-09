import { describe, expect, it } from "vitest";
import {
  japaneseLanguage,
  normalizeJapaneseInput,
  romajiToHiragana,
  toHiragana,
} from "../../src/languages/japanese";

describe("romaji to hiragana conversion", () => {
  it.each([
    ["a", "あ"],
    ["ka", "か"],
    ["shi", "し"],
    ["si", "し"],
    ["chi", "ち"],
    ["tsu", "つ"],
    ["fu", "ふ"],
    ["ji", "じ"],
    ["wo", "を"],
    ["kyou", "きょう"],
    ["sha", "しゃ"],
    ["cha", "ちゃ"],
    ["nya", "にゃ"],
    ["gakkou", "がっこう"],
    ["matcha", "まっちゃ"],
    ["kitte", "きって"],
    ["zasshi", "ざっし"],
    ["shinbun", "しんぶん"],
    ["sempai", "せんぱい"],
    ["amma", "あんま"],
    ["konnichiwa", "こんにちわ"],
    ["kan'i", "かんい"],
    ["shin'you", "しんよう"],
    ["nn", "ん"],
    ["konn", "こん"],
    ["xwa", "ゎ"],
    ["xka", "ヵ"],
    ["ga", "が"],
    ["pa", "ぱ"],
    ["dzu", "づ"],
    ["ltu", "っ"],
    ["ko-hi-", "こーひー"],
  ])("converts %s", (romaji, hiragana) => {
    expect(romajiToHiragana(romaji)).toBe(hiragana);
  });

  it("leaves kana and non-romaji text unchanged", () => {
    expect(romajiToHiragana("あ")).toBe("あ");
    expect(romajiToHiragana("123!?")).toBe("123!?");
  });

  it("keeps an unfinished trailing n or m pending while typing", () => {
    const typeRomaji = (value: string): string => {
      let raw = "";
      let converted = "";
      for (const character of value) {
        raw += character;
        converted = romajiToHiragana(raw, { finalize: false });
      }
      return converted;
    };

    expect(typeRomaji("ni")).toBe("に");
    expect(typeRomaji("mizu")).toBe("みず");
    expect(typeRomaji("konnichiwa")).toBe("こんにちわ");
    expect(typeRomaji("nn")).toBe("ん");
    expect(typeRomaji("konna")).toBe("こんな");
    expect(typeRomaji("hon")).toBe("ほn");
    expect(romajiToHiragana(typeRomaji("hon"))).toBe("ほん");
  });
});

describe("kana normalization", () => {
  it("converts katakana to hiragana", () => {
    expect(toHiragana("カタカナ")).toBe("かたかな");
    expect(toHiragana("ヴァイオリン")).toBe("ゔぁいおりん");
    expect(toHiragana("ｶﾞｯｺｳ")).toBe("がっこう");
  });

  it("trims, collapses whitespace, and lowercases Latin text", () => {
    expect(normalizeJapaneseInput("  GAKKOU  ")).toBe("gakkou");
    expect(normalizeJapaneseInput("がっ　　こう")).toBe("がっ こう");
  });

  it("does not fold katakana in the display normalization", () => {
    expect(normalizeJapaneseInput("カタカナ")).toBe("カタカナ");
  });
});

describe("japanese answer checking", () => {
  it("matches exact answers and alternate readings", () => {
    expect(
      japaneseLanguage.checkAnswer("学生", ["学生", "がくせい"]).correct,
    ).toBe(true);
    const result = japaneseLanguage.checkAnswer("がくせい", [
      "学生",
      "がくせい",
    ]);
    expect(result.correct).toBe(true);
    expect(result.matchedAnswer).toBe("がくせい");
  });

  it("matches case-insensitively and ignores surrounding whitespace", () => {
    expect(
      japaneseLanguage.checkAnswer("  STUDENT ", ["student"]).correct,
    ).toBe(true);
  });

  it("accepts romaji input for kana answers", () => {
    expect(japaneseLanguage.checkAnswer("gakkou", ["がっこう"]).correct).toBe(
      true,
    );
    expect(japaneseLanguage.checkAnswer("shi", ["し"]).correct).toBe(true);
  });

  it("accepts kana input for a romaji answer when the answer is a reading", () => {
    expect(
      japaneseLanguage.checkAnswer("がっこう", ["gakkou"], {
        answerType: "kana",
      }).correct,
    ).toBe(true);
    expect(japaneseLanguage.checkAnswer("がっこう", ["gakkou"]).correct).toBe(
      false,
    );
  });

  it("treats hiragana and katakana readings as equivalent", () => {
    expect(japaneseLanguage.checkAnswer("カタカナ", ["かたかな"]).correct).toBe(
      true,
    );
  });

  it("keeps long vowels distinct", () => {
    expect(japaneseLanguage.checkAnswer("こう", ["こー"]).correct).toBe(false);
    expect(japaneseLanguage.checkAnswer("こー", ["こー"]).correct).toBe(true);
    expect(japaneseLanguage.checkAnswer("kou", ["こう"]).correct).toBe(true);
    expect(japaneseLanguage.checkAnswer("ko-", ["こー"]).correct).toBe(true);
  });

  it("keeps small kana and dakuten distinct", () => {
    expect(japaneseLanguage.checkAnswer("きゃ", ["きや"]).correct).toBe(false);
    expect(japaneseLanguage.checkAnswer("きや", ["きゃ"]).correct).toBe(false);
    expect(japaneseLanguage.checkAnswer("か", ["が"]).correct).toBe(false);
    expect(japaneseLanguage.checkAnswer("が", ["か"]).correct).toBe(false);
  });

  it("never treats an empty answer as correct", () => {
    expect(japaneseLanguage.checkAnswer("   ", ["", "あ"]).correct).toBe(false);
  });

  it("does not equate kanji with a kana reading", () => {
    expect(japaneseLanguage.checkAnswer("学生", ["がくせい"]).correct).toBe(
      false,
    );
    expect(japaneseLanguage.checkAnswer("がくせい", ["学生"]).correct).toBe(
      false,
    );
  });

  it("exposes Japanese language metadata", () => {
    expect(japaneseLanguage.id).toBe("ja");
    expect(japaneseLanguage.name).toBe("Japanese");
    expect(japaneseLanguage.nativeName).toBe("日本語");
    expect(japaneseLanguage.direction).toBe("ltr");
    expect(japaneseLanguage.capabilities.writingSystems).toContain("hiragana");
    expect(japaneseLanguage.capabilities.writingSystems).toContain("katakana");
  });
});
