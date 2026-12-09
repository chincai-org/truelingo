import {
  readJapaneseCounter,
  readJapaneseNumber,
} from "../../languages/japanese";
import type { ContentCollection, CounterLearningItem } from "../types";
import { numbersCountersMetadata } from "./numbers.meta";

const ENGLISH_NUMBERS: readonly string[] = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
  "twenty",
];

const MONTHS = [
  "",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function englishNumber(value: number): string {
  return (
    ENGLISH_NUMBERS[value] ??
    (value === 100
      ? "one hundred"
      : value === 1000
        ? "one thousand"
        : value === 10000
          ? "ten thousand"
          : String(value))
  );
}

function plural(value: number, one: string, many: string): string {
  return `${englishNumber(value)} ${value === 1 ? one : many}`;
}

function ordinal(value: number): string {
  const suffix =
    value % 100 >= 11 && value % 100 <= 13
      ? "th"
      : value % 10 === 1
        ? "st"
        : value % 10 === 2
          ? "nd"
          : value % 10 === 3
            ? "rd"
            : "th";
  return `${value}${suffix}`;
}

function labelFor(counter: string, value: number): string {
  switch (counter) {
    case "":
      return englishNumber(value);
    case "つ":
      return plural(value, "thing", "things");
    case "人":
      return plural(value, "person", "people");
    case "本":
      return plural(value, "long object", "long objects");
    case "枚":
      return plural(value, "flat object", "flat objects");
    case "匹":
      return plural(value, "small animal", "small animals");
    case "回":
      return plural(value, "time", "times");
    case "歳":
      return `${englishNumber(value)} year${value === 1 ? "" : "s"} old`;
    case "月":
      return MONTHS[value] ?? `${value} month`;
    case "日":
      return `the ${ordinal(value)} day of the month`;
    case "時":
      return `${englishNumber(value)} o'clock`;
    case "分":
      return plural(value, "minute", "minutes");
    case "円":
      return `${englishNumber(value)} yen`;
    case "年":
      return plural(value, "year", "years");
    case "杯":
      return plural(value, "cup", "cups");
    case "冊":
      return plural(value, "book", "books");
    case "階":
      return plural(value, "floor", "floors");
    case "軒":
      return plural(value, "house", "houses");
    case "個":
      return plural(value, "item", "items");
    default:
      return `${englishNumber(value)} ${counter}`;
  }
}

interface CounterDefinition {
  readonly counter: string;
  readonly slug: string;
  readonly usage: string;
  readonly values: readonly number[];
}

const COUNTERS: readonly CounterDefinition[] = [
  {
    counter: "つ",
    slug: "tsu",
    usage: "General native-Japanese counter for things from one to ten.",
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  {
    counter: "人",
    slug: "people",
    usage: "Counts people. One and two are irregular.",
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 20],
  },
  {
    counter: "本",
    slug: "hon",
    usage: "Counts long, thin objects such as bottles, pens, and trains.",
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100],
  },
  {
    counter: "枚",
    slug: "mai",
    usage: "Counts flat objects such as paper, plates, and shirts.",
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  {
    counter: "匹",
    slug: "hiki",
    usage: "Counts small animals such as cats and fish.",
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  {
    counter: "回",
    slug: "kai",
    usage: "Counts occurrences or times.",
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  {
    counter: "歳",
    slug: "sai",
    usage: "Counts years of age. Twenty is the irregular はたち.",
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20],
  },
  {
    counter: "月",
    slug: "gatsu",
    usage: "Names the months of the year.",
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  },
  {
    counter: "日",
    slug: "nichi",
    usage:
      "Names days of the month. The first ten days and several others are irregular.",
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 17, 19, 20, 24],
  },
  {
    counter: "時",
    slug: "ji",
    usage: "Tells the hour of the day.",
    values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  },
  {
    counter: "分",
    slug: "fun",
    usage: "Counts minutes. Several readings change the final sound.",
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  {
    counter: "円",
    slug: "en",
    usage: "Counts Japanese yen.",
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100],
  },
  {
    counter: "年",
    slug: "nen",
    usage: "Counts years.",
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
];

function requiredReading(value: number, counter: string): string {
  const reading = readJapaneseCounter(value, counter);
  if (reading === undefined) {
    throw new Error(`No Japanese reading for ${value}${counter}.`);
  }
  return reading;
}

const numberItems: readonly CounterLearningItem[] = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100, 1000, 10000, 12345,
].map((value) => ({
  id: `ja:counter:number:${String(value).padStart(5, "0")}`,
  languageId: "ja",
  type: "counter",
  collectionId: numbersCountersMetadata.id,
  tags: ["numbers", "reading", "foundation"],
  level: "beginner",
  data: {
    value,
    reading: requiredReading(value, ""),
    meanings: [englishNumber(value)],
    usage: "A plain number without a counter.",
  },
}));

const counterItems: readonly CounterLearningItem[] = COUNTERS.flatMap(
  ({ counter, slug, usage, values }) =>
    values.map((value) => ({
      id: `ja:counter:${slug}:${String(value).padStart(5, "0")}`,
      languageId: "ja",
      type: "counter",
      collectionId: numbersCountersMetadata.id,
      tags: ["numbers", "counters", slug],
      level: "beginner",
      data: {
        value,
        counter,
        reading: requiredReading(value, counter),
        numberReading: readJapaneseNumber(value) ?? "",
        meanings: [labelFor(counter, value)],
        usage,
      },
    })),
);

export const numbersCountersCollection: ContentCollection<CounterLearningItem> =
  {
    ...numbersCountersMetadata,
    source: "builtin",
    items: [...numberItems, ...counterItems],
  };
