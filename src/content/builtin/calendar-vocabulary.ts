import type { ContentCollection, VocabularyLearningItem } from "../types";
import { calendarVocabularyMetadata } from "./vocabulary.meta";

interface CalendarEntry {
  readonly word: string;
  readonly reading: string;
  readonly meaning: string;
  readonly example: {
    readonly japanese: string;
    readonly reading: string;
    readonly translation: string;
  };
}

const days: readonly CalendarEntry[] = [
  {
    word: "月曜日",
    reading: "げつようび",
    meaning: "Monday",
    example: {
      japanese: "月曜日に学校へ行きます。",
      reading: "げつようびにがっこうへいきます。",
      translation: "I go to school on Monday.",
    },
  },
  {
    word: "火曜日",
    reading: "かようび",
    meaning: "Tuesday",
    example: {
      japanese: "火曜日に日本語を勉強します。",
      reading: "かようびににほんごをべんきょうします。",
      translation: "I study Japanese on Tuesday.",
    },
  },
  {
    word: "水曜日",
    reading: "すいようび",
    meaning: "Wednesday",
    example: {
      japanese: "水曜日に友達と会います。",
      reading: "すいようびにともだちとあいます。",
      translation: "I meet a friend on Wednesday.",
    },
  },
  {
    word: "木曜日",
    reading: "もくようび",
    meaning: "Thursday",
    example: {
      japanese: "木曜日に映画を見ます。",
      reading: "もくようびにえいがをみます。",
      translation: "I watch a movie on Thursday.",
    },
  },
  {
    word: "金曜日",
    reading: "きんようび",
    meaning: "Friday",
    example: {
      japanese: "金曜日にレストランへ行きます。",
      reading: "きんようびにレストランへいきます。",
      translation: "I go to a restaurant on Friday.",
    },
  },
  {
    word: "土曜日",
    reading: "どようび",
    meaning: "Saturday",
    example: {
      japanese: "土曜日に公園へ行きました。",
      reading: "どようびにこうえんへいきました。",
      translation: "I went to the park on Saturday.",
    },
  },
  {
    word: "日曜日",
    reading: "にちようび",
    meaning: "Sunday",
    example: {
      japanese: "日曜日に家でゆっくり休みます。",
      reading: "にちようびにいえでゆっくりやすみます。",
      translation: "I relax at home on Sunday.",
    },
  },
];

const items: readonly VocabularyLearningItem[] = days.map(
  ({ word, reading, meaning, example }, index) => ({
    id: `ja:vocabulary:calendar:${String(index + 1).padStart(4, "0")}`,
    languageId: "ja",
    type: "vocabulary",
    collectionId: calendarVocabularyMetadata.id,
    tags: ["vocabulary", "calendar", "days-of-the-week"],
    level: "beginner",
    ...(word === "月曜日"
      ? { relatedItemIds: ["ja:vocabulary:gemination:0002"] }
      : {}),
    data: {
      word,
      reading,
      readings: [reading],
      meanings: [meaning],
      partOfSpeech: ["noun"],
      examples: [
        {
          japanese: example.japanese,
          reading: example.reading,
          translation: example.translation,
        },
      ],
    },
  }),
);

export const calendarVocabularyCollection: ContentCollection<VocabularyLearningItem> =
  {
    ...calendarVocabularyMetadata,
    source: "builtin",
    items,
  };
