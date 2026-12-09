import type { ContentManifestEntry } from "../types";

export const foundationSentencesMetadata = {
  id: "ja-sentences-foundation",
  languageId: "ja",
  category: "sentence",
  name: "Foundation Sentences",
  description:
    "Everyday Japanese sentences with furigana, translations, word order practice, and fill-in-the-blank exercises.",
  version: "1.0.0",
  contentPath: "builtin/sentences-foundation",
  itemCount: 14,
} as const satisfies ContentManifestEntry;

export const foundationReadingMetadata = {
  id: "ja-reading-foundation",
  languageId: "ja",
  category: "reading",
  name: "Foundation Reading",
  description:
    "Short reading passages with furigana, translations, and comprehension questions.",
  version: "1.1.0",
  contentPath: "builtin/reading-foundation",
  itemCount: 6,
} as const satisfies ContentManifestEntry;
