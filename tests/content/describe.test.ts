import { describe, expect, it } from "vitest";
import {
  contentPrimaryText,
  contentSecondaryText,
} from "../../src/content/describe";
import type { ContentItem } from "../../src/content/types";
import { japaneseLanguage } from "../../src/languages/japanese";

function vocabulary(data: Record<string, unknown>): ContentItem {
  return {
    id: "test",
    languageId: "ja",
    type: "vocabulary",
    collectionId: "test",
    tags: [],
    data,
  } as unknown as ContentItem;
}

describe("content describe helpers", () => {
  it("shows vocabulary readings without okurigana markers", () => {
    const subject = vocabulary({
      word: "大きい",
      reading: "おお.きい",
      readings: ["おお.きい"],
      meanings: ["big"],
    });

    expect(contentPrimaryText(subject)).toBe("大きい");
    expect(contentSecondaryText(subject, japaneseLanguage)).toBe(
      "おおきい · big",
    );
    expect(contentSecondaryText(subject)).toBe("おお.きい · big");
  });

  it("shows counter readings without okurigana markers", () => {
    const subject = {
      id: "counter",
      languageId: "ja",
      type: "counter",
      collectionId: "test",
      tags: [],
      data: { value: 1, reading: "ひと.つ", meanings: ["one"] },
    } as unknown as ContentItem;

    expect(contentSecondaryText(subject, japaneseLanguage)).toBe(
      "ひとつ · one",
    );
  });
});
