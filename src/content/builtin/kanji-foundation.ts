import type { ContentCollection, KanjiLearningItem } from "../types";
import { foundationKanjiMetadata } from "./kanji-foundation.meta";

interface KanjiEntry {
  readonly character: string;
  readonly onyomi: readonly string[];
  readonly kunyomi: readonly string[];
  readonly meanings: readonly string[];
  readonly strokeCount: number;
  readonly radicals: readonly string[];
  readonly components: readonly string[];
  readonly codepoint: string;
  readonly examples: readonly {
    readonly word: string;
    readonly reading: string;
    readonly meaning: string;
    readonly relatedItemId: string;
  }[];
}

// Readings, meanings, stroke counts, and classical radicals are derived from
// KANJIDIC2 (Electronic Dictionary Research and Development Group,
// CC BY-SA 4.0). Stroke-order SVGs come from KanjiVG (Ulrich Apel,
// CC BY-SA 3.0). See THIRD_PARTY_NOTICES.md.
const entries: readonly KanjiEntry[] = [
  {
    character: "駅",
    onyomi: ["エキ"],
    kunyomi: [],
    meanings: ["station"],
    strokeCount: 14,
    radicals: ["馬"],
    components: ["馬", "尺"],
    codepoint: "099c5",
    examples: [
      {
        word: "駅",
        reading: "えき",
        meaning: "station",
        relatedItemId: "n5_0001",
      },
    ],
  },
  {
    character: "後",
    onyomi: ["ゴ", "コウ"],
    kunyomi: ["のち", "うし.ろ", "うしろ", "あと"],
    meanings: ["behind", "back"],
    strokeCount: 9,
    radicals: ["彳"],
    components: ["彳", "幺", "夂"],
    codepoint: "05f8c",
    examples: [
      {
        word: "後",
        reading: "あと",
        meaning: "afterwards",
        relatedItemId: "n5_0002",
      },
      {
        word: "後ろ",
        reading: "うしろ",
        meaning: "behind",
        relatedItemId: "n5_0012",
      },
    ],
  },
  {
    character: "雨",
    onyomi: ["ウ"],
    kunyomi: ["あめ", "あま-", "-さめ"],
    meanings: ["rain"],
    strokeCount: 8,
    radicals: ["雨"],
    components: [],
    codepoint: "096e8",
    examples: [
      {
        word: "雨",
        reading: "あめ",
        meaning: "rain",
        relatedItemId: "n5_0003",
      },
    ],
  },
  {
    character: "行",
    onyomi: ["コウ", "ギョウ", "アン"],
    kunyomi: ["い.く", "ゆ.く", "-ゆ.き", "-ゆき"],
    meanings: ["going", "journey"],
    strokeCount: 6,
    radicals: ["行"],
    components: [],
    codepoint: "0884c",
    examples: [
      {
        word: "行く",
        reading: "いく",
        meaning: "to go",
        relatedItemId: "n5_0004",
      },
    ],
  },
  {
    character: "一",
    onyomi: ["イチ", "イツ"],
    kunyomi: ["ひと-", "ひと.つ"],
    meanings: ["one"],
    strokeCount: 1,
    radicals: ["一"],
    components: [],
    codepoint: "04e00",
    examples: [
      { word: "一", reading: "いち", meaning: "one", relatedItemId: "n5_0005" },
      {
        word: "一日",
        reading: "いちにち",
        meaning: "one day (いちにち), first of the month (ついたち)",
        relatedItemId: "n5_0006",
      },
    ],
  },
  {
    character: "日",
    onyomi: ["ニチ", "ジツ"],
    kunyomi: ["ひ", "-び", "-か"],
    meanings: ["day", "sun"],
    strokeCount: 4,
    radicals: ["日"],
    components: [],
    codepoint: "065e5",
    examples: [
      {
        word: "一日",
        reading: "いちにち",
        meaning: "one day (いちにち), first of the month (ついたち)",
        relatedItemId: "n5_0006",
      },
      {
        word: "五日",
        reading: "いつか",
        meaning: "five days, fifth day",
        relatedItemId: "n5_0007",
      },
    ],
  },
  {
    character: "五",
    onyomi: ["ゴ"],
    kunyomi: ["いつ", "いつ.つ"],
    meanings: ["five"],
    strokeCount: 4,
    radicals: ["二"],
    components: [],
    codepoint: "04e94",
    examples: [
      {
        word: "五日",
        reading: "いつか",
        meaning: "five days, fifth day",
        relatedItemId: "n5_0007",
      },
      {
        word: "五つ",
        reading: "いつつ",
        meaning: "five",
        relatedItemId: "n5_0008",
      },
    ],
  },
  {
    character: "今",
    onyomi: ["コン", "キン"],
    kunyomi: ["いま"],
    meanings: ["now"],
    strokeCount: 4,
    radicals: ["人"],
    components: [],
    codepoint: "04eca",
    examples: [
      { word: "今", reading: "いま", meaning: "now", relatedItemId: "n5_0009" },
      {
        word: "今日",
        reading: "きょう",
        meaning: "Today",
        relatedItemId: "n5_0034",
      },
    ],
  },
  {
    character: "入",
    onyomi: ["ニュウ", "ジュ"],
    kunyomi: ["い.る", "-い.る", "-い.り", "い.れる"],
    meanings: ["enter", "insert"],
    strokeCount: 2,
    radicals: ["入"],
    components: [],
    codepoint: "05165",
    examples: [
      {
        word: "入れる",
        reading: "いれる",
        meaning: "to put in",
        relatedItemId: "n5_0010",
      },
      {
        word: "入る",
        reading: "はいる",
        meaning: "to enter, to contain",
        relatedItemId: "n5_0082",
      },
    ],
  },
  {
    character: "上",
    onyomi: ["ジョウ", "ショウ", "シャン"],
    kunyomi: ["うえ", "-うえ", "うわ-", "かみ"],
    meanings: ["above", "up"],
    strokeCount: 3,
    radicals: ["一"],
    components: [],
    codepoint: "04e0a",
    examples: [
      {
        word: "上",
        reading: "うえ",
        meaning: "on top of",
        relatedItemId: "n5_0011",
      },
    ],
  },
  {
    character: "生",
    onyomi: ["セイ", "ショウ"],
    kunyomi: ["い.きる", "い.かす", "い.ける", "う.まれる"],
    meanings: ["life", "genuine"],
    strokeCount: 5,
    radicals: ["生"],
    components: [],
    codepoint: "0751f",
    examples: [
      {
        word: "学生",
        reading: "がくせい",
        meaning: "Student",
        relatedItemId: "n5_0027",
      },
      {
        word: "先生",
        reading: "せんせい",
        meaning: "teacher, doctor",
        relatedItemId: "n5_0057",
      },
    ],
  },
  {
    character: "大",
    onyomi: ["ダイ", "タイ"],
    kunyomi: ["おお-", "おお.きい", "-おお.いに"],
    meanings: ["large", "big"],
    strokeCount: 3,
    radicals: ["大"],
    components: [],
    codepoint: "05927",
    examples: [
      {
        word: "大きい",
        reading: "おおきい",
        meaning: "big",
        relatedItemId: "n5_0014",
      },
      {
        word: "大きな",
        reading: "おおきな",
        meaning: "big",
        relatedItemId: "n5_0015",
      },
    ],
  },
  {
    character: "母",
    onyomi: ["ボ"],
    kunyomi: ["はは", "も"],
    meanings: ["mother"],
    strokeCount: 5,
    radicals: ["母"],
    components: [],
    codepoint: "06bcd",
    examples: [
      {
        word: "母",
        reading: "はは",
        meaning: "mother",
        relatedItemId: "n5_0181",
      },
    ],
  },
  {
    character: "金",
    onyomi: ["キン", "コン", "ゴン"],
    kunyomi: ["かね", "かな-", "-がね"],
    meanings: ["gold"],
    strokeCount: 8,
    radicals: ["金"],
    components: [],
    codepoint: "091d1",
    examples: [
      {
        word: "お金",
        reading: "おかね",
        meaning: "money",
        relatedItemId: "n5_0017",
      },
      {
        word: "金曜日",
        reading: "きんようび",
        meaning: "Friday",
        relatedItemId: "n5_0147",
      },
    ],
  },
  {
    character: "父",
    onyomi: ["フ"],
    kunyomi: ["ちち"],
    meanings: ["father"],
    strokeCount: 4,
    radicals: ["父"],
    components: [],
    codepoint: "07236",
    examples: [
      {
        word: "父",
        reading: "ちち",
        meaning: "father",
        relatedItemId: "n5_0189",
      },
    ],
  },
  {
    character: "男",
    onyomi: ["ダン", "ナン"],
    kunyomi: ["おとこ", "お"],
    meanings: ["male"],
    strokeCount: 7,
    radicals: ["田"],
    components: ["田", "力"],
    codepoint: "07537",
    examples: [
      {
        word: "男",
        reading: "おとこ",
        meaning: "Man",
        relatedItemId: "n5_0019",
      },
      {
        word: "男の子",
        reading: "おとこのこ",
        meaning: "Boy",
        relatedItemId: "n5_0020",
      },
    ],
  },
  {
    character: "子",
    onyomi: ["シ", "ス", "ツ"],
    kunyomi: ["こ", "-こ", "ね"],
    meanings: ["child"],
    strokeCount: 3,
    radicals: ["子"],
    components: [],
    codepoint: "05b50",
    examples: [
      {
        word: "男の子",
        reading: "おとこのこ",
        meaning: "Boy",
        relatedItemId: "n5_0020",
      },
      {
        word: "女の子",
        reading: "おんなのこ",
        meaning: "Girl",
        relatedItemId: "n5_0023",
      },
    ],
  },
  {
    character: "人",
    onyomi: ["ジン", "ニン"],
    kunyomi: ["ひと", "-り", "-と"],
    meanings: ["person"],
    strokeCount: 2,
    radicals: ["人"],
    components: [],
    codepoint: "04eba",
    examples: [
      {
        word: "大人",
        reading: "おとな",
        meaning: "Adult",
        relatedItemId: "n5_0021",
      },
      {
        word: "外国人",
        reading: "がいこくじん",
        meaning: "Foreigner",
        relatedItemId: "n5_0025",
      },
    ],
  },
  {
    character: "女",
    onyomi: ["ジョ", "ニョ", "ニョウ"],
    kunyomi: ["おんな", "め"],
    meanings: ["woman", "female"],
    strokeCount: 3,
    radicals: ["女"],
    components: [],
    codepoint: "05973",
    examples: [
      {
        word: "女",
        reading: "おんな",
        meaning: "Woman",
        relatedItemId: "n5_0022",
      },
      {
        word: "女の子",
        reading: "おんなのこ",
        meaning: "Girl",
        relatedItemId: "n5_0023",
      },
    ],
  },
  {
    character: "外",
    onyomi: ["ガイ", "ゲ"],
    kunyomi: ["そと", "ほか", "はず.す", "はず.れる"],
    meanings: ["outside"],
    strokeCount: 5,
    radicals: ["夕"],
    components: ["夕", "卜"],
    codepoint: "05916",
    examples: [
      {
        word: "外国",
        reading: "がいこく",
        meaning: "foreign country",
        relatedItemId: "n5_0024",
      },
      {
        word: "外国人",
        reading: "がいこくじん",
        meaning: "Foreigner",
        relatedItemId: "n5_0025",
      },
    ],
  },
];

const items: readonly KanjiLearningItem[] = entries.map((entry, index) => ({
  id: `ja:kanji:foundation:${String(index + 1).padStart(4, "0")}`,
  languageId: "ja",
  type: "kanji",
  collectionId: foundationKanjiMetadata.id,
  tags: ["kanji", "n5", "stroke-order", "writing"],
  level: "N5",
  source: "kanjidic2+kanjivg",
  relatedItemIds: entry.examples.map((example) => example.relatedItemId),
  media: [
    {
      path: `media/kanjivg/${entry.codepoint}.svg`,
      kind: "image",
      mimeType: "image/svg+xml",
      alt: `Stroke order for ${entry.character}`,
    },
  ],
  data: {
    character: entry.character,
    onyomi: entry.onyomi,
    kunyomi: entry.kunyomi,
    meanings: entry.meanings,
    strokeCount: entry.strokeCount,
    radicals: entry.radicals,
    components: entry.components,
    examples: entry.examples.map(
      ({ relatedItemId: _relatedItemId, ...example }) => example,
    ),
  },
}));

export const foundationKanjiCollection: ContentCollection<KanjiLearningItem> = {
  ...foundationKanjiMetadata,
  source: "builtin",
  items,
};
