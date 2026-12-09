import type { ContentCollection, SentenceLearningItem } from "../types";
import { foundationSentencesMetadata } from "./sentences.meta";

interface SentenceEntry {
  readonly text: string;
  readonly reading: string;
  readonly furigana: string;
  readonly translation: string;
  readonly tokens: readonly string[];
  readonly notes?: string;
  readonly blank?: { readonly text: string; readonly answer: string };
  readonly relatedItemIds?: readonly string[];
}

const entries: readonly SentenceEntry[] = [
  {
    text: "私は学生です。",
    reading: "わたしはがくせいです。",
    furigana: "私[わたし]は学生[がくせい]です。",
    translation: "I am a student.",
    tokens: ["私", "は", "学生", "です", "。"],
    notes: "です is the polite copula.",
    blank: { text: "私は学生___。", answer: "です" },
  },
  {
    text: "これは本です。",
    reading: "これはほんです。",
    furigana: "これは本[ほん]です。",
    translation: "This is a book.",
    tokens: ["これ", "は", "本", "です", "。"],
    notes: "これ means 'this'.",
  },
  {
    text: "猫がいます。",
    reading: "ねこがいます。",
    furigana: "猫[ねこ]がいます。",
    translation: "There is a cat.",
    tokens: ["猫", "が", "います", "。"],
    notes: "います is used for people and animals.",
  },
  {
    text: "水を飲みます。",
    reading: "みずをのみます。",
    furigana: "水[みず]を飲[の]みます。",
    translation: "I drink water.",
    tokens: ["水", "を", "飲みます", "。"],
    notes: "を marks the direct object.",
    blank: { text: "水___飲みます。", answer: "を" },
    relatedItemIds: ["ja:grammar:particles:0003"],
  },
  {
    text: "学校に行きます。",
    reading: "がっこうにいきます。",
    furigana: "学校[がっこう]に行[い]きます。",
    translation: "I go to school.",
    tokens: ["学校", "に", "行きます", "。"],
    notes: "に marks the destination.",
    blank: { text: "学校___行きます。", answer: "に" },
    relatedItemIds: [
      "ja:grammar:particles:0004",
      "ja:vocabulary:gemination:0002",
    ],
  },
  {
    text: "日本語を勉強します。",
    reading: "にほんごをべんきょうします。",
    furigana: "日本語[にほんご]を勉強[べんきょう]します。",
    translation: "I study Japanese.",
    tokens: ["日本語", "を", "勉強します", "。"],
    notes: "勉強します is the polite form of 勉強する.",
    blank: { text: "日本語___勉強します。", answer: "を" },
    relatedItemIds: ["ja:grammar:particles:0003"],
  },
  {
    text: "昨日、映画を見ました。",
    reading: "きのう、えいがをみました。",
    furigana: "昨日[きのう]、映画[えいが]を見[み]ました。",
    translation: "Yesterday I watched a movie.",
    tokens: ["昨日", "、", "映画", "を", "見ました", "。"],
    notes: "見ました is the polite past form of 見る.",
  },
  {
    text: "明日、友達と会います。",
    reading: "あした、ともだちとあいます。",
    furigana: "明日[あした]、友達[ともだち]と会[あ]います。",
    translation: "Tomorrow I will meet a friend.",
    tokens: ["明日", "、", "友達", "と", "会います", "。"],
    notes: "と marks the person you meet or do something with.",
    relatedItemIds: ["ja:grammar:particles:0007"],
  },
  {
    text: "この店は安いです。",
    reading: "このみせはやすいです。",
    furigana: "この店[みせ]は安[やす]いです。",
    translation: "This shop is cheap.",
    tokens: ["この", "店", "は", "安い", "です", "。"],
    notes: "安い is an i-adjective.",
    blank: { text: "この店は___です。", answer: "安い" },
  },
  {
    text: "ここで待ってください。",
    reading: "ここでまってください。",
    furigana: "ここで待[ま]ってください。",
    translation: "Please wait here.",
    tokens: ["ここ", "で", "待って", "ください", "。"],
    notes: "で marks the place where the action happens.",
    relatedItemIds: ["ja:grammar:particles:0005"],
  },
  {
    text: "彼は日本語が上手です。",
    reading: "かれはにほんごがじょうずです。",
    furigana: "彼[かれ]は日本語[にほんご]が上手[じょうず]です。",
    translation: "He is good at Japanese.",
    tokens: ["彼", "は", "日本語", "が", "上手", "です", "。"],
    notes: "上手 is a na-adjective.",
  },
  {
    text: "雨が降っています。",
    reading: "あめがふっています。",
    furigana: "雨[あめ]が降[ふ]っています。",
    translation: "It is raining.",
    tokens: ["雨", "が", "降って", "います", "。"],
    notes: "降っています describes an action in progress.",
    blank: { text: "雨が___います。", answer: "降って" },
    relatedItemIds: ["ja:grammar:particles:0013"],
  },
  {
    text: "私はコーヒーよりお茶が好きです。",
    reading: "わたしはコーヒーよりおちゃがすきです。",
    furigana: "私[わたし]はコーヒーよりお茶[おちゃ]が好[す]きです。",
    translation: "I like tea more than coffee.",
    tokens: [
      "私",
      "は",
      "コーヒー",
      "より",
      "お茶",
      "が",
      "好き",
      "です",
      "。",
    ],
    notes: "より marks the standard of comparison.",
    relatedItemIds: [
      "ja:grammar:particles:0012",
      "ja:vocabulary:katakana:0001",
    ],
  },
  {
    text: "週末は何をしますか。",
    reading: "しゅうまつはなにをしますか。",
    furigana: "週末[しゅうまつ]は何[なに]をしますか。",
    translation: "What will you do on the weekend?",
    tokens: ["週末", "は", "何", "を", "します", "か", "。"],
    notes: "か marks a question.",
  },
];

const items: readonly SentenceLearningItem[] = entries.map((entry, index) => ({
  id: `ja:sentence:foundation:${String(index + 1).padStart(4, "0")}`,
  languageId: "ja",
  type: "sentence",
  collectionId: foundationSentencesMetadata.id,
  tags: ["sentence", "foundation", "furigana"],
  level: "beginner",
  ...(entry.relatedItemIds === undefined
    ? {}
    : { relatedItemIds: [...entry.relatedItemIds] }),
  data: {
    text: entry.text,
    reading: entry.reading,
    furigana: entry.furigana,
    translation: entry.translation,
    tokens: [...entry.tokens],
    ...(entry.notes === undefined ? {} : { notes: entry.notes }),
    ...(entry.blank === undefined ? {} : { blank: { ...entry.blank } }),
  },
}));

export const foundationSentencesCollection: ContentCollection<SentenceLearningItem> =
  {
    ...foundationSentencesMetadata,
    source: "builtin",
    items,
  };
