import type { FuriganaSegment } from "../types";

const KANJI_PATTERN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u;

function trailingKanji(value: string): number {
  let index = value.length;
  while (index > 0) {
    const character = value.slice(index - 1, index);
    if (!KANJI_PATTERN.test(character)) {
      break;
    }
    index -= 1;
  }
  return index;
}

function pushPlain(segments: FuriganaSegment[], text: string): void {
  if (text.length === 0) {
    return;
  }
  const last = segments.at(-1);
  if (last !== undefined && last.reading === undefined) {
    segments[segments.length - 1] = { text: `${last.text}${text}` };
    return;
  }
  segments.push({ text });
}

/**
 * Parses two furigana notations:
 *
 * - `{食べる|たべる}` annotates an explicit base and is unambiguous.
 * - `私[わたし]` annotates the kanji run immediately before the bracket.
 *
 * Malformed annotations are kept as plain text rather than dropping content.
 */
export function parseJapaneseFurigana(text: string): FuriganaSegment[] {
  const segments: FuriganaSegment[] = [];
  let plainStart = 0;
  let index = 0;

  while (index < text.length) {
    const character = text[index];

    if (character === "{") {
      const separator = text.indexOf("|", index + 1);
      const end = separator < 0 ? -1 : text.indexOf("}", separator + 1);
      if (separator > index + 1 && end > separator + 1) {
        pushPlain(segments, text.slice(plainStart, index));
        segments.push({
          text: text.slice(index + 1, separator),
          reading: text.slice(separator + 1, end),
        });
        index = end + 1;
        plainStart = index;
        continue;
      }
    }

    if (character === "[") {
      const end = text.indexOf("]", index + 1);
      if (end > index + 1) {
        const before = text.slice(plainStart, index);
        const split = trailingKanji(before);
        pushPlain(segments, before.slice(0, split));
        const base = before.slice(split);
        if (base.length > 0) {
          segments.push({
            text: base,
            reading: text.slice(index + 1, end),
          });
          index = end + 1;
          plainStart = index;
          continue;
        }
      }
    }

    index += 1;
  }

  pushPlain(segments, text.slice(plainStart));
  return segments;
}
