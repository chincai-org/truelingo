import type { AnswerContext, AnswerResult, LanguageModule } from "../types";
import {
  classifyJapaneseVerb,
  conjugateJapaneseAdjective,
  conjugateJapaneseVerb,
} from "./conjugation";
import { parseJapaneseFurigana } from "./furigana";
import { normalizeJapaneseInput, toHiragana } from "./kana";
import { readJapaneseCounter, readJapaneseNumber } from "./numbers";
import { parseJapanesePitchAccent } from "./pitch-accent";
import { romajiToHiragana } from "./romaji";
import {
  containsHan,
  displayJapaneseReading,
  japaneseSpeechText,
} from "./speech";

const KANA_PATTERN = /[\u3040-\u30ff\u31f0-\u31ff]/u;
const ROMAJI_PATTERN = /^[a-z' -]+$/u;

function containsKana(value: string): boolean {
  return KANA_PATTERN.test(value);
}

function isRomaji(value: string): boolean {
  return value.length > 0 && ROMAJI_PATTERN.test(value);
}

function findMatch(
  input: string,
  acceptedAnswers: readonly string[],
  context: AnswerContext | undefined,
): string | undefined {
  const normalizedInput = normalizeJapaneseInput(input);
  if (normalizedInput.length === 0) {
    return undefined;
  }

  const foldedInput = toHiragana(normalizedInput);
  const candidates = acceptedAnswers
    .map((answer) => ({
      original: answer,
      normalized: normalizeJapaneseInput(answer),
    }))
    .filter((candidate) => candidate.normalized.length > 0);

  for (const candidate of candidates) {
    if (normalizedInput === candidate.normalized) {
      return candidate.original;
    }
  }

  for (const candidate of candidates) {
    if (foldedInput === toHiragana(candidate.normalized)) {
      return candidate.original;
    }
  }

  const inputIsRomaji = isRomaji(normalizedInput);
  const answerHasKana = candidates.some((candidate) =>
    containsKana(candidate.normalized),
  );
  if (inputIsRomaji && answerHasKana) {
    const convertedInput = toHiragana(romajiToHiragana(normalizedInput));
    for (const candidate of candidates) {
      if (convertedInput === toHiragana(candidate.normalized)) {
        return candidate.original;
      }
    }
  }

  if (context?.answerType === "kana" && containsKana(foldedInput)) {
    for (const candidate of candidates) {
      if (!isRomaji(candidate.normalized)) {
        continue;
      }
      const convertedAnswer = toHiragana(
        romajiToHiragana(candidate.normalized),
      );
      if (foldedInput === convertedAnswer) {
        return candidate.original;
      }
    }
  }

  return undefined;
}

/**
 * Japanese module. It owns script normalization, romaji conversion, and
 * Japanese answer comparison; the content and storage layers stay
 * language-neutral.
 */
export const japaneseLanguage: LanguageModule = {
  id: "ja",
  name: "Japanese",
  nativeName: "日本語",
  direction: "ltr",
  capabilities: {
    writingSystems: ["hiragana", "katakana", "kanji"],
    inputConversion: true,
    answerChecking: true,
    conjugation: true,
    numberReading: true,
    furigana: true,
  },

  normalizeInput: normalizeJapaneseInput,

  checkAnswer(
    input: string,
    acceptedAnswers: readonly string[],
    context?: AnswerContext,
  ): AnswerResult {
    const matchedAnswer = findMatch(input, acceptedAnswers, context);

    return {
      correct: matchedAnswer !== undefined,
      normalizedInput: normalizeJapaneseInput(input),
      ...(matchedAnswer === undefined ? {} : { matchedAnswer }),
    };
  },

  convertInput: romajiToHiragana,

  conjugateVerb: conjugateJapaneseVerb,

  conjugateAdjective: conjugateJapaneseAdjective,

  readNumber: readJapaneseNumber,

  readCounter: readJapaneseCounter,

  parseFurigana: parseJapaneseFurigana,

  speechText: japaneseSpeechText,

  displayReading: displayJapaneseReading,

  formatPitchAccent: parseJapanesePitchAccent,

  foldForSearch(value: string): string {
    return toHiragana(normalizeJapaneseInput(value));
  },
};

export {
  classifyJapaneseVerb,
  conjugateJapaneseAdjective,
  conjugateJapaneseVerb,
  containsHan,
  displayJapaneseReading,
  japaneseSpeechText,
  normalizeJapaneseInput,
  parseJapaneseFurigana,
  readJapaneseCounter,
  readJapaneseNumber,
  romajiToHiragana,
  toHiragana,
};
