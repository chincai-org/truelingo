import type { ContentCollection, VocabularyLearningItem } from "../types";
import { katakanaLoanwordsMetadata } from "./vocabulary.meta";

interface Loanword {
  readonly word: string;
  readonly meanings: readonly string[];
  readonly related?: readonly string[];
  readonly example?: {
    readonly japanese: string;
    readonly reading: string;
    readonly translation: string;
  };
}

const words: readonly Loanword[] = [
  {
    word: "コーヒー",
    meanings: ["coffee"],
    related: ["ja:vocabulary:katakana:0014"],
    example: {
      japanese: "毎朝コーヒーを飲みます。",
      reading: "まいあさコーヒーをのみます。",
      translation: "I drink coffee every morning.",
    },
  },
  {
    word: "パン",
    meanings: ["bread"],
    related: ["ja:vocabulary:katakana:0007"],
    example: {
      japanese: "朝ごはんにパンを食べます。",
      reading: "あさごはんにパンをたべます。",
      translation: "I eat bread for breakfast.",
    },
  },
  {
    word: "テレビ",
    meanings: ["television"],
    related: ["ja:vocabulary:katakana:0019", "ja:vocabulary:katakana:0020"],
    example: {
      japanese: "夜はテレビを見ます。",
      reading: "よるはテレビをみます。",
      translation: "I watch television at night.",
    },
  },
  {
    word: "カメラ",
    meanings: ["camera"],
    related: ["ja:vocabulary:katakana:0006"],
    example: {
      japanese: "新しいカメラを買いました。",
      reading: "あたらしいカメラをかいました。",
      translation: "I bought a new camera.",
    },
  },
  {
    word: "コンピューター",
    meanings: ["computer"],
    related: ["ja:vocabulary:katakana:0006"],
  },
  {
    word: "スマートフォン",
    meanings: ["smartphone"],
  },
  {
    word: "レストラン",
    meanings: ["restaurant"],
    related: ["ja:vocabulary:katakana:0002"],
    example: {
      japanese: "駅の近くにレストランがあります。",
      reading: "えきのちかくにレストランがあります。",
      translation: "There is a restaurant near the station.",
    },
  },
  {
    word: "ホテル",
    meanings: ["hotel"],
    related: ["ja:vocabulary:katakana:0007"],
  },
  {
    word: "タクシー",
    meanings: ["taxi"],
    related: ["ja:vocabulary:katakana:0010"],
  },
  {
    word: "バス",
    meanings: ["bus"],
    related: ["ja:vocabulary:katakana:0009"],
    example: {
      japanese: "バスで学校へ行きます。",
      reading: "バスでがっこうへいきます。",
      translation: "I go to school by bus.",
    },
  },
  {
    word: "カード",
    meanings: ["card"],
  },
  {
    word: "シャツ",
    meanings: ["shirt"],
    related: ["ja:vocabulary:katakana:0013"],
  },
  {
    word: "ズボン",
    meanings: ["trousers", "pants"],
    related: ["ja:vocabulary:katakana:0012"],
  },
  {
    word: "コップ",
    meanings: ["cup", "glass"],
    related: ["ja:vocabulary:katakana:0001"],
  },
  {
    word: "ペン",
    meanings: ["pen"],
    related: ["ja:vocabulary:katakana:0016"],
  },
  {
    word: "ノート",
    meanings: ["notebook"],
    related: ["ja:vocabulary:katakana:0015"],
  },
  {
    word: "テーブル",
    meanings: ["table"],
  },
  {
    word: "ドア",
    meanings: ["door"],
  },
  {
    word: "ニュース",
    meanings: ["news"],
    related: ["ja:vocabulary:katakana:0003"],
  },
  {
    word: "ゲーム",
    meanings: ["game"],
    related: ["ja:vocabulary:katakana:0003"],
  },
];

const items: readonly VocabularyLearningItem[] = words.map(
  ({ word, meanings, related, example }, index) => ({
    id: `ja:vocabulary:katakana:${String(index + 1).padStart(4, "0")}`,
    languageId: "ja",
    type: "vocabulary",
    collectionId: katakanaLoanwordsMetadata.id,
    tags: ["katakana", "loanword", "vocabulary"],
    level: "beginner",
    ...(related === undefined ? {} : { relatedItemIds: [...related] }),
    data: {
      word,
      reading: word,
      readings: [word],
      meanings: [...meanings],
      partOfSpeech: ["noun"],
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

export const katakanaLoanwordsCollection: ContentCollection<VocabularyLearningItem> =
  {
    ...katakanaLoanwordsMetadata,
    source: "builtin",
    items,
  };
