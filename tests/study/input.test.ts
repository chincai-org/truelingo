import { describe, expect, it } from "vitest";
import {
  convertAnswerInput,
  createAnswerInputState,
} from "../../src/features/study/input";
import { japaneseLanguage } from "../../src/languages/japanese";

function typeRomaji(value: string): string {
  const state = createAnswerInputState(japaneseLanguage);
  let display = "";
  for (const character of value) {
    display = state.convert(display + character).display;
  }
  return display;
}

describe("study answer input", () => {
  it("keeps n and m syllables typable while showing converted kana", () => {
    expect(typeRomaji("ni")).toBe("に");
    expect(typeRomaji("mizu")).toBe("みず");
    expect(typeRomaji("konnichiwa")).toBe("こんにちわ");
  });

  it("turns nn into ん without leaking a pending n", () => {
    expect(typeRomaji("nn")).toBe("ん");
    expect(typeRomaji("konna")).toBe("こんな");
    expect(typeRomaji("konnichiwa")).toBe("こんにちわ");
  });

  it("finalizes a trailing n for answer checking", () => {
    expect(convertAnswerInput("hon", japaneseLanguage)).toEqual({
      display: "ほn",
      complete: "ほん",
    });
  });
});
