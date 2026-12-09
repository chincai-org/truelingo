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
  name: "Numbers 0–20",
  description:
    "The Russian number words from ноль to двадцать, with stress marks for pronunciation.",
  version: "1.0.0",
  contentPath: "builtin/russian-numbers",
  itemCount: 21,
} as const satisfies ContentManifestEntry;

export const russianVocabularyMetadata = {
  id: "ru-vocabulary-core",
  languageId: "ru",
  category: "vocabulary",
  name: "Russian Core Vocabulary",
  description:
    "155 high-frequency Russian words: everyday objects, people, places, time, verbs, adjectives, colours, and greetings.",
  version: "1.0.0",
  contentPath: "builtin/russian-vocabulary",
  itemCount: 155,
} as const satisfies ContentManifestEntry;
