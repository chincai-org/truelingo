import type { ContentCollection, CounterLearningItem } from "../../types";
import { russianNumbersMetadata } from "./meta";

/**
 * Russian numbers use the existing `counter` category: a value plus the word
 * that reads it. `reading` is the Cyrillic word with a stress mark, which the
 * Russian language module strips before speech and keeps for display.
 */
const numbers: readonly { value: number; reading: string; meaning: string }[] =
  [
    { value: 0, reading: "ноль", meaning: "zero" },
    { value: 1, reading: "оди́н", meaning: "one" },
    { value: 2, reading: "два", meaning: "two" },
    { value: 3, reading: "три", meaning: "three" },
    { value: 4, reading: "четы́ре", meaning: "four" },
    { value: 5, reading: "пять", meaning: "five" },
    { value: 6, reading: "шесть", meaning: "six" },
    { value: 7, reading: "семь", meaning: "seven" },
    { value: 8, reading: "во́семь", meaning: "eight" },
    { value: 9, reading: "де́вять", meaning: "nine" },
    { value: 10, reading: "де́сять", meaning: "ten" },
    { value: 11, reading: "оди́ннадцать", meaning: "eleven" },
    { value: 12, reading: "двена́дцать", meaning: "twelve" },
    { value: 13, reading: "трина́дцать", meaning: "thirteen" },
    { value: 14, reading: "четы́рнадцать", meaning: "fourteen" },
    { value: 15, reading: "пятна́дцать", meaning: "fifteen" },
    { value: 16, reading: "шестна́дцать", meaning: "sixteen" },
    { value: 17, reading: "семна́дцать", meaning: "seventeen" },
    { value: 18, reading: "восемна́дцать", meaning: "eighteen" },
    { value: 19, reading: "девятна́дцать", meaning: "nineteen" },
    { value: 20, reading: "два́дцать", meaning: "twenty" },
    { value: 21, reading: "два́дцать оди́н", meaning: "twenty-one" },
    { value: 22, reading: "два́дцать два", meaning: "twenty-two" },
    { value: 23, reading: "два́дцать три", meaning: "twenty-three" },
    { value: 24, reading: "два́дцать четы́ре", meaning: "twenty-four" },
    { value: 25, reading: "два́дцать пять", meaning: "twenty-five" },
    { value: 26, reading: "два́дцать шесть", meaning: "twenty-six" },
    { value: 27, reading: "два́дцать семь", meaning: "twenty-seven" },
    { value: 28, reading: "два́дцать во́семь", meaning: "twenty-eight" },
    { value: 29, reading: "два́дцать де́вять", meaning: "twenty-nine" },
    { value: 30, reading: "три́дцать", meaning: "thirty" },
    { value: 40, reading: "со́рок", meaning: "forty" },
    { value: 50, reading: "пятьдеся́т", meaning: "fifty" },
    { value: 60, reading: "шестьдеся́т", meaning: "sixty" },
    { value: 70, reading: "се́мьдесят", meaning: "seventy" },
    { value: 80, reading: "во́семьдесят", meaning: "eighty" },
    { value: 90, reading: "девяно́сто", meaning: "ninety" },
    { value: 100, reading: "сто", meaning: "one hundred" },
    { value: 1000, reading: "ты́сяча", meaning: "one thousand" },
  ];

const items: readonly CounterLearningItem[] = numbers.map(
  ({ value, reading, meaning }, index) => {
    return {
      id: `ru:counter:number:${String(index + 1).padStart(4, "0")}`,
      languageId: "ru",
      type: "counter",
      collectionId: russianNumbersMetadata.id,
      tags: ["numbers", "foundation"],
      level: "A1",
      data: {
        value,
        reading,
        meanings: [meaning],
      },
    };
  },
);

export const russianNumbersCollection: ContentCollection<CounterLearningItem> =
  {
    ...russianNumbersMetadata,
    source: "builtin",
    items,
  };
