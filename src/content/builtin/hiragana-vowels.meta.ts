/**
 * Metadata shared by the manifest and the collection module. Keeping it in a
 * separate module lets the manifest describe the collection without importing
 * the collection's item data.
 */
export const hiraganaVowelsMetadata = {
  id: "ja-kana-hiragana-vowels",
  languageId: "ja",
  category: "kana",
  name: "Hiragana Vowels",
  description:
    "The five basic hiragana vowels. This built-in collection demonstrates manifest-driven content loading.",
  version: "1.0.0",
} as const;
