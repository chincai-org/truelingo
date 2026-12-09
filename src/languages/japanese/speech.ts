import type { ContentItem } from "../../content/types";

const KANA_PATTERN = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HAN_PATTERN = /\p{Script=Han}/u;
const LATIN_PATTERN = /[A-Za-z]/u;

/** Whether the text contains a Han ideograph the speech engine cannot read. */
export function containsHan(value: string): boolean {
  return HAN_PATTERN.test(value);
}

/**
 * A reading is safe to speak only when it is kana (plus punctuation) and has
 * no kanji or Latin text for eSpeak NG to mangle.
 */
function isSpeakableReading(value: string | undefined): value is string {
  return (
    value !== undefined &&
    KANA_PATTERN.test(value) &&
    !containsHan(value) &&
    !LATIN_PATTERN.test(value)
  );
}

function firstSpeakableReading(
  ...values: readonly (string | undefined)[]
): string | undefined {
  return values.find(isSpeakableReading);
}

/**
 * Drops text the speech engine cannot read instead of passing kanji through.
 * Returning `undefined` hides the speech aid, which is honest; speaking a
 * kanji makes eSpeak NG say "Chinese letter" or skip it.
 */
function readableText(
  written: string,
  reading: string | undefined,
): string | undefined {
  if (isSpeakableReading(reading)) {
    return reading;
  }
  return containsHan(written) ? undefined : written;
}

/**
 * The engine has no morphological analyser: handed a kanji it says "Chinese
 * letter", and it silently skips kanji inside mixed text. Every branch below
 * therefore prefers a kana reading supplied by the content.
 */
function kanjiReading(
  data: Extract<ContentItem, { type: "kanji" }>["data"],
): string | undefined {
  const standalone = data.examples?.find(
    (example) =>
      example.word === data.character && isSpeakableReading(example.reading),
  );
  if (standalone?.reading !== undefined) {
    return standalone.reading;
  }
  // A kun'yomi without okurigana markers can be spoken as-is. Readings like
  // "おお.きい" carry okurigana, so the on'yomi is the cleaner fallback.
  const plainKun = data.kunyomi.find(
    (reading) => !/[-.]/u.test(reading) && isSpeakableReading(reading),
  );
  if (plainKun !== undefined) {
    return plainKun;
  }
  const onyomi = data.onyomi.find(isSpeakableReading);
  if (onyomi !== undefined) {
    return onyomi;
  }
  const markedKun = data.kunyomi.find(isSpeakableReading);
  return markedKun === undefined
    ? undefined
    : displayJapaneseReading(markedKun);
}
/** Strips KANJIDIC okurigana markers such as "おお.きい" for display and speech. */
export function displayJapaneseReading(reading: string): string {
  return reading.replace(/[-.]/gu, "");
}

/** Text a Japanese speech engine can read for this item, or none. */
export function japaneseSpeechText(item: ContentItem): string | undefined {
  switch (item.type) {
    case "kana":
      return item.data.character;
    case "kanji":
      return kanjiReading(item.data);
    case "vocabulary":
      return readableText(
        item.data.word,
        firstSpeakableReading(item.data.reading, ...(item.data.readings ?? [])),
      );
    case "conjugation":
      return readableText(
        item.data.value,
        firstSpeakableReading(item.data.valueReading),
      );
    case "counter":
      return readableText(
        `${item.data.value}${item.data.counter ?? ""}`,
        item.data.reading,
      );
    case "sentence":
      return readableText(
        item.data.text,
        firstSpeakableReading(item.data.reading),
      );
    case "grammar":
    case "reading":
    case "custom":
      return undefined;
  }
}
