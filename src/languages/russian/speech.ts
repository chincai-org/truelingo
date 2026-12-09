import type { ContentItem } from "../../content/types";
import { stripStress } from "./text";

const CYRILLIC_PATTERN = /\p{Script=Cyrillic}/u;

/**
 * Russian is written as it is spoken, so the word itself is the speech text.
 * The stress mark is removed first: eSpeak NG does not ignore U+0301, it moves
 * the stress and produces the wrong word (молоко́ becomes molóka).
 */
export function russianSpeechText(item: ContentItem): string | undefined {
  switch (item.type) {
    case "vocabulary":
      return speakable(item.data.word);
    case "sentence":
      return speakable(item.data.text);
    case "reading":
      return speakable(item.data.title);
    // A number is spoken as its word; the numeral would be read digit by digit.
    case "counter":
      return speakable(item.data.numberReading ?? item.data.reading);
    case "custom": {
      const word = item.data.word ?? item.data.term ?? item.data.text;
      return typeof word === "string" ? speakable(word) : undefined;
    }
    default:
      // Kana, kanji, counters, and Japanese conjugation forms do not exist in
      // Russian content; return nothing rather than guess.
      return undefined;
  }
}

function speakable(value: string): string | undefined {
  const stripped = stripStress(value).trim();
  return CYRILLIC_PATTERN.test(stripped) ? stripped : undefined;
}
