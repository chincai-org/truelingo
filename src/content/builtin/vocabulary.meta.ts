import type { ContentManifestEntry } from "../types";

export const katakanaLoanwordsMetadata = {
  id: "ja-vocabulary-katakana-loanwords",
  languageId: "ja",
  category: "vocabulary",
  name: "Katakana Loanwords",
  description:
    "Common katakana words borrowed from other languages, with readings and example sentences.",
  version: "1.0.0",
  contentPath: "builtin/katakana-loanwords",
  itemCount: 20,
} as const satisfies ContentManifestEntry;

export const geminationVocabularyMetadata = {
  id: "ja-vocabulary-gemination",
  languageId: "ja",
  category: "vocabulary",
  name: "Small Tsu and Long Sounds",
  description:
    "Everyday words that practise small っ, long vowels, and doubled consonants.",
  version: "1.0.0",
  contentPath: "builtin/gemination-vocabulary",
  itemCount: 15,
} as const satisfies ContentManifestEntry;

export const calendarVocabularyMetadata = {
  id: "ja-vocabulary-calendar",
  languageId: "ja",
  category: "vocabulary",
  name: "Days of the Week",
  description:
    "The seven days of the week with readings, meanings, and example sentences.",
  version: "1.0.0",
  contentPath: "builtin/calendar-vocabulary",
  itemCount: 7,
} as const satisfies ContentManifestEntry;
