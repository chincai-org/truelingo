import type { ContentManifestEntry } from "../types";

export const hiraganaChartMetadata = {
  id: "ja-kana-hiragana",
  languageId: "ja",
  category: "kana",
  name: "Hiragana Chart",
  description:
    "The full hiragana chart: basic characters, dakuten, handakuten, and combination kana.",
  version: "1.0.0",
  contentPath: "builtin/hiragana",
  itemCount: 104,
} as const satisfies ContentManifestEntry;

export const katakanaChartMetadata = {
  id: "ja-kana-katakana",
  languageId: "ja",
  category: "kana",
  name: "Katakana Chart",
  description:
    "The full katakana chart: basic characters, dakuten, handakuten, and combination kana.",
  version: "1.0.0",
  contentPath: "builtin/katakana",
  itemCount: 104,
} as const satisfies ContentManifestEntry;
