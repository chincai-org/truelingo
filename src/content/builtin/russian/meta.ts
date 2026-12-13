import type { CefrLevel } from "../../levels";
import type { ContentManifestEntry } from "../../types";

export const russianAlphabetMetadata = {
  id: "ru-vocabulary-alphabet",
  languageId: "ru",
  category: "vocabulary",
  name: "Cyrillic Alphabet",
  description:
    "The 33 letters of the Russian alphabet. Letters carry no reading because Cyrillic is written as it sounds.",
  version: "1.0.0",
  contentPath: "builtin/russian-alphabet",
  itemCount: 33,
} as const satisfies ContentManifestEntry;

export const russianNumbersMetadata = {
  id: "ru-numbers",
  languageId: "ru",
  category: "counter",
  name: "Numbers 0–1000",
  description:
    "Russian number words from ноль to ты́сяча, including the tens and the compound forms from twenty-one to twenty-nine.",
  version: "1.1.0",
  contentPath: "builtin/russian-numbers",
  itemCount: 39,
} as const satisfies ContentManifestEntry;

export const russianVocabularyMetadata = {
  id: "ru-vocabulary-core",
  languageId: "ru",
  category: "vocabulary",
  name: "Russian Core Vocabulary",
  description:
    "526 high-frequency Russian words: people, body, home, food, city, travel, calendar, animals, clothing, adjectives, verbs, adverbs, and everyday phrases.",
  version: "2.0.0",
  contentPath: "builtin/russian-vocabulary",
  itemCount: 526,
} as const satisfies ContentManifestEntry;

export const russianGrammarMetadata = {
  id: "ru-grammar-core",
  languageId: "ru",
  category: "grammar",
  name: "Russian Grammar",
  description:
    "Gender, plurals, pronouns, present and past tense, aspect, cases, prepositions, and sentence patterns, each with examples and cloze practice.",
  version: "1.0.0",
  contentPath: "builtin/russian-grammar",
  itemCount: 45,
} as const satisfies ContentManifestEntry;

export const russianSentencesMetadata = {
  id: "ru-sentences-core",
  languageId: "ru",
  category: "sentence",
  name: "Russian Sentences",
  description:
    "120 everyday Russian sentences with translations, grammar notes, and fill-in-the-blank practice.",
  version: "1.0.0",
  contentPath: "builtin/russian-sentences",
  itemCount: 120,
} as const satisfies ContentManifestEntry;

export const russianReadingMetadata = {
  id: "ru-reading-core",
  languageId: "ru",
  category: "reading",
  name: "Russian Reading",
  description:
    "Twelve short Russian passages with translations and comprehension questions, from introductions to everyday life.",
  version: "1.0.0",
  contentPath: "builtin/russian-reading",
  itemCount: 12,
} as const satisfies ContentManifestEntry;

const CEFR_ATTRIBUTION =
  "SMARTool A1–B2 vocabulary (CC BY 4.0, UiT The Arctic University of Norway), joined with OpenRussian.org dictionary data (CC BY-SA 4.0).";
const CEFR_FREQUENCY_ATTRIBUTION =
  "OpenRussian.org dictionary data (CC BY-SA 4.0), level-banded with word frequencies from the Leipzig Corpora Collection (CC BY 4.0).";

export const russianCefrMetadata = {
  A1: {
    id: "ru-vocabulary-a1",
    languageId: "ru",
    category: "vocabulary",
    level: "A1",
    name: "Russian A1 Vocabulary",
    description:
      "481 beginner words for family, home, food, and everyday actions, with stress marks, English meanings, and example sentences.",
    version: "1.0.0",
    attribution: CEFR_ATTRIBUTION,
    license: "CC-BY-4.0 AND CC-BY-SA-4.0",
    contentPath: "builtin/russian-cefr-a1",
    itemCount: 481,
  },
  A2: {
    id: "ru-vocabulary-a2",
    languageId: "ru",
    category: "vocabulary",
    level: "A2",
    name: "Russian A2 Vocabulary",
    description:
      "478 elementary words for daily life, travel, shopping, and simple past and future conversations.",
    version: "1.0.0",
    attribution: CEFR_ATTRIBUTION,
    license: "CC-BY-4.0 AND CC-BY-SA-4.0",
    contentPath: "builtin/russian-cefr-a2",
    itemCount: 478,
  },
  B1: {
    id: "ru-vocabulary-b1",
    languageId: "ru",
    category: "vocabulary",
    level: "B1",
    name: "Russian B1 Vocabulary",
    description:
      "Intermediate words for work, study, health, and opinions, with stress marks and example sentences.",
    version: "1.0.0",
    attribution: CEFR_ATTRIBUTION,
    license: "CC-BY-4.0 AND CC-BY-SA-4.0",
    contentPath: "builtin/russian-cefr-b1",
    itemCount: 763,
  },
  B2: {
    id: "ru-vocabulary-b2",
    languageId: "ru",
    category: "vocabulary",
    level: "B2",
    name: "Russian B2 Vocabulary",
    description:
      "Upper-intermediate words for news, abstract topics, and fluent discussion.",
    version: "1.0.0",
    attribution: CEFR_ATTRIBUTION,
    license: "CC-BY-4.0 AND CC-BY-SA-4.0",
    contentPath: "builtin/russian-cefr-b2",
    itemCount: 1642,
  },
  C1: {
    id: "ru-vocabulary-c1",
    languageId: "ru",
    category: "vocabulary",
    level: "C1",
    name: "Russian C1 Vocabulary",
    description:
      "Advanced words beyond the B2 core, selected by corpus frequency and paired with English meanings.",
    version: "1.0.0",
    attribution: CEFR_FREQUENCY_ATTRIBUTION,
    license: "CC-BY-SA-4.0 AND CC-BY-4.0",
    contentPath: "builtin/russian-cefr-c1",
    itemCount: 1000,
  },
  C2: {
    id: "ru-vocabulary-c2",
    languageId: "ru",
    category: "vocabulary",
    level: "C2",
    name: "Russian C2 Vocabulary",
    description:
      "Mastery-level words from the next frequency band, with stress marks and English meanings.",
    version: "1.0.0",
    attribution: CEFR_FREQUENCY_ATTRIBUTION,
    license: "CC-BY-SA-4.0 AND CC-BY-4.0",
    contentPath: "builtin/russian-cefr-c2",
    itemCount: 1000,
  },
} as const satisfies Readonly<Record<CefrLevel, ContentManifestEntry>>;
