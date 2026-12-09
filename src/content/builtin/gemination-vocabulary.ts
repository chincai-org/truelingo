import type { ContentCollection, VocabularyLearningItem } from "../types";
import { geminationVocabularyMetadata } from "./vocabulary.meta";

interface GeminationWord {
  readonly word: string;
  readonly reading: string;
  readonly meanings: readonly string[];
  readonly partOfSpeech: readonly string[];
  readonly example?: {
    readonly japanese: string;
    readonly reading: string;
    readonly translation: string;
  };
}

const words: readonly GeminationWord[] = [
  {
    word: "切手",
    reading: "きって",
    meanings: ["postage stamp"],
    partOfSpeech: ["noun"],
    example: {
      japanese: "切手を三枚ください。",
      reading: "きってをさんまいください。",
      translation: "Three stamps, please.",
    },
  },
  {
    word: "学校",
    reading: "がっこう",
    meanings: ["school"],
    partOfSpeech: ["noun"],
    example: {
      japanese: "毎日学校へ行きます。",
      reading: "まいにちがっこうへいきます。",
      translation: "I go to school every day.",
    },
  },
  {
    word: "結婚",
    reading: "けっこん",
    meanings: ["marriage"],
    partOfSpeech: ["noun", "suru-verb"],
  },
  {
    word: "雑誌",
    reading: "ざっし",
    meanings: ["magazine"],
    partOfSpeech: ["noun"],
  },
  {
    word: "一緒",
    reading: "いっしょ",
    meanings: ["together", "same"],
    partOfSpeech: ["noun", "na-adjective"],
    example: {
      japanese: "一緒に行きましょう。",
      reading: "いっしょにいきましょう。",
      translation: "Let's go together.",
    },
  },
  {
    word: "真っ直ぐ",
    reading: "まっすぐ",
    meanings: ["straight", "directly"],
    partOfSpeech: ["adverb", "na-adjective"],
  },
  {
    word: "切符",
    reading: "きっぷ",
    meanings: ["ticket"],
    partOfSpeech: ["noun"],
  },
  {
    word: "発表",
    reading: "はっぴょう",
    meanings: ["presentation", "announcement"],
    partOfSpeech: ["noun", "suru-verb"],
  },
  {
    word: "出発",
    reading: "しゅっぱつ",
    meanings: ["departure"],
    partOfSpeech: ["noun", "suru-verb"],
  },
  {
    word: "ゆっくり",
    reading: "ゆっくり",
    meanings: ["slowly", "at ease"],
    partOfSpeech: ["adverb"],
    example: {
      japanese: "ゆっくり話してください。",
      reading: "ゆっくりはなしてください。",
      translation: "Please speak slowly.",
    },
  },
  {
    word: "はっきり",
    reading: "はっきり",
    meanings: ["clearly", "distinctly"],
    partOfSpeech: ["adverb"],
  },
  {
    word: "ずっと",
    reading: "ずっと",
    meanings: ["continuously", "all along"],
    partOfSpeech: ["adverb"],
  },
  {
    word: "ロボット",
    reading: "ロボット",
    meanings: ["robot"],
    partOfSpeech: ["noun"],
  },
  {
    word: "カップ",
    reading: "カップ",
    meanings: ["cup"],
    partOfSpeech: ["noun"],
  },
  {
    word: "ペット",
    reading: "ペット",
    meanings: ["pet"],
    partOfSpeech: ["noun"],
  },
];

const items: readonly VocabularyLearningItem[] = words.map(
  ({ word, reading, meanings, partOfSpeech, example }, index) => ({
    id: `ja:vocabulary:gemination:${String(index + 1).padStart(4, "0")}`,
    languageId: "ja",
    type: "vocabulary",
    collectionId: geminationVocabularyMetadata.id,
    tags: ["small-tsu", "long-vowels", "vocabulary"],
    level: "beginner",
    data: {
      word,
      reading,
      readings: [reading],
      meanings: [...meanings],
      partOfSpeech: [...partOfSpeech],
      ...(example === undefined
        ? {}
        : {
            examples: [
              {
                japanese: example.japanese,
                reading: example.reading,
                translation: example.translation,
              },
            ],
          }),
    },
  }),
);

export const geminationVocabularyCollection: ContentCollection<VocabularyLearningItem> =
  {
    ...geminationVocabularyMetadata,
    source: "builtin",
    items,
  };
