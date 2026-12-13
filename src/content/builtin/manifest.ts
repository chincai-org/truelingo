import { CONTENT_MANIFEST_VERSION, type ContentManifest } from "../types";
import { conjugationCoreMetadata } from "./conjugation.meta";
import { grammarParticlesMetadata } from "./grammar.meta";
import { hiraganaVowelsMetadata } from "./hiragana-vowels.meta";
import { jlptManifestEntries } from "./jlpt/meta";
import {
  hiraganaChartMetadata,
  katakanaChartMetadata,
} from "./kana-chart.meta";
import { foundationKanjiMetadata } from "./kanji-foundation.meta";
import { numbersCountersMetadata } from "./numbers.meta";
import {
  russianAlphabetMetadata,
  russianCefrMetadata,
  russianGrammarMetadata,
  russianNumbersMetadata,
  russianReadingMetadata,
  russianSentencesMetadata,
  russianVocabularyMetadata,
} from "./russian/meta";
import {
  foundationReadingMetadata,
  foundationSentencesMetadata,
} from "./sentences.meta";
import {
  calendarVocabularyMetadata,
  geminationVocabularyMetadata,
  katakanaLoanwordsMetadata,
} from "./vocabulary.meta";

/**
 * The manifest is the authoritative discovery list for built-in content.
 * Collections are loaded by content path, never hardcoded in the UI.
 */
export const builtinContentManifest: ContentManifest = {
  version: CONTENT_MANIFEST_VERSION,
  collections: [
    {
      ...hiraganaVowelsMetadata,
      contentPath: "builtin/hiragana-vowels",
      itemCount: 5,
    },
    hiraganaChartMetadata,
    katakanaChartMetadata,
    katakanaLoanwordsMetadata,
    geminationVocabularyMetadata,
    calendarVocabularyMetadata,
    numbersCountersMetadata,
    grammarParticlesMetadata,
    conjugationCoreMetadata,
    foundationSentencesMetadata,
    foundationReadingMetadata,
    foundationKanjiMetadata,
    ...jlptManifestEntries,
    russianAlphabetMetadata,
    russianNumbersMetadata,
    russianVocabularyMetadata,
    russianGrammarMetadata,
    russianSentencesMetadata,
    russianReadingMetadata,
    russianCefrMetadata.A1,
    russianCefrMetadata.A2,
    russianCefrMetadata.B1,
    russianCefrMetadata.B2,
    russianCefrMetadata.C1,
    russianCefrMetadata.C2,
  ],
};
