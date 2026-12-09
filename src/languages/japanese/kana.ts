const HIRAGANA_START = 0x3041;
const KATAKANA_START = 0x30a1;
const KATAKANA_END = 0x30f6;
const KATAKANA_TO_HIRAGANA_OFFSET = KATAKANA_START - HIRAGANA_START;
const KATAKANA_ITERATION_MARK = 0x30fd;
const KATAKANA_VOICED_ITERATION_MARK = 0x30fe;
const HIRAGANA_ITERATION_MARK = 0x309d;
const HIRAGANA_VOICED_ITERATION_MARK = 0x309e;

/**
 * Converts full-width katakana to hiragana. Half-width katakana is normalized
 * first, so dakuten and handakuten become precomposed characters. Long-vowel
 * marks, small kana, and kanji are left untouched.
 */
export function toHiragana(value: string): string {
  let result = "";

  for (const character of value.normalize("NFKC")) {
    const codePoint = character.codePointAt(0) ?? 0;

    if (codePoint >= KATAKANA_START && codePoint <= KATAKANA_END) {
      result += String.fromCodePoint(codePoint - KATAKANA_TO_HIRAGANA_OFFSET);
    } else if (codePoint === KATAKANA_ITERATION_MARK) {
      result += String.fromCodePoint(HIRAGANA_ITERATION_MARK);
    } else if (codePoint === KATAKANA_VOICED_ITERATION_MARK) {
      result += String.fromCodePoint(HIRAGANA_VOICED_ITERATION_MARK);
    } else {
      result += character;
    }
  }

  return result;
}

/**
 * Canonical form for comparison and display. It normalizes width, trims,
 * collapses whitespace, and lowercases Latin text. It deliberately does not
 * fold hiragana and katakana, because callers may want to display the original
 * script.
 */
export function normalizeJapaneseInput(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
}
