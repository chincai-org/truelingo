import type { ContentManifestEntry } from "../types";

export const foundationKanjiMetadata = {
  id: "ja-kanji-foundation",
  languageId: "ja",
  category: "kanji",
  name: "Foundation Kanji",
  description:
    "Twenty beginner kanji with readings, meanings, stroke counts, radicals, vocabulary examples, and KanjiVG stroke-order diagrams.",
  version: "1.0.0",
  contentPath: "builtin/kanji-foundation",
  itemCount: 20,
  attribution:
    "Readings, meanings, stroke counts, and radicals derived from KANJIDIC2 (EDRDG). Stroke-order diagrams from KanjiVG (Ulrich Apel).",
  license: "CC BY-SA 4.0 (data) / CC BY-SA 3.0 (stroke-order diagrams)",
} as const satisfies ContentManifestEntry;
