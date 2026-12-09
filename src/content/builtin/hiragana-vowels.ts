import type { ContentCollection, KanaLearningItem } from "../types";
import { hiraganaVowelsMetadata } from "./hiragana-vowels.meta";

const vowels: readonly { character: string; romaji: string }[] = [
  { character: "あ", romaji: "a" },
  { character: "い", romaji: "i" },
  { character: "う", romaji: "u" },
  { character: "え", romaji: "e" },
  { character: "お", romaji: "o" },
];

const items: readonly KanaLearningItem[] = vowels.map(
  ({ character, romaji }, index) => {
    return {
      id: `ja:kana:hiragana:vowel:${String(index + 1).padStart(4, "0")}`,
      languageId: "ja",
      type: "kana",
      collectionId: hiraganaVowelsMetadata.id,
      tags: ["hiragana", "vowels", "foundation"],
      level: "beginner",
      data: {
        character,
        romaji: [romaji],
        script: "hiragana",
      },
    };
  },
);

export const hiraganaVowelsCollection: ContentCollection<KanaLearningItem> = {
  ...hiraganaVowelsMetadata,
  source: "builtin",
  items,
};
