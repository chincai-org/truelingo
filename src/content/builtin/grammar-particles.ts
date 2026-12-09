import type { ContentCollection, GrammarLearningItem } from "../types";
import { grammarParticlesMetadata } from "./grammar.meta";

interface GrammarEntry {
  readonly pattern: string;
  readonly meaning: string;
  readonly explanation: string;
  readonly examples: readonly {
    readonly japanese: string;
    readonly reading: string;
    readonly translation: string;
  }[];
  readonly cloze: { readonly text: string; readonly answer: string };
  readonly comparison?: string;
}

const entries: readonly GrammarEntry[] = [
  {
    pattern: "N は N です",
    meaning: "A is B; は marks the topic",
    explanation:
      "は marks the topic of the sentence. It is written は but pronounced わ.",
    examples: [
      {
        japanese: "私は学生です。",
        reading: "わたしはがくせいです。",
        translation: "I am a student.",
      },
      {
        japanese: "これは本です。",
        reading: "これはほんです。",
        translation: "This is a book.",
      },
    ],
    cloze: { text: "私___学生です。", answer: "は" },
    comparison:
      "は presents the topic. が often marks the subject or introduces new information.",
  },
  {
    pattern: "N が あります／います",
    meaning: "there is N; が marks the subject",
    explanation:
      "が marks the subject. Use います for people and animals, and あります for things.",
    examples: [
      {
        japanese: "猫がいます。",
        reading: "ねこがいます。",
        translation: "There is a cat.",
      },
      {
        japanese: "机の上に本があります。",
        reading: "つくえのうえにほんがあります。",
        translation: "There is a book on the desk.",
      },
    ],
    cloze: { text: "猫___います。", answer: "が" },
    comparison:
      "が highlights the subject, especially new or emphasized information.",
  },
  {
    pattern: "N を V",
    meaning: "do V to N; を marks the direct object",
    explanation:
      "を marks the direct object of a verb. It is written を but pronounced お.",
    examples: [
      {
        japanese: "水を飲みます。",
        reading: "みずをのみます。",
        translation: "I drink water.",
      },
      {
        japanese: "本を読みます。",
        reading: "ほんをよみます。",
        translation: "I read a book.",
      },
    ],
    cloze: { text: "水___飲みます。", answer: "を" },
  },
  {
    pattern: "N に V",
    meaning: "to/at/on N",
    explanation:
      "に marks a destination, a point in time, or the place where something exists.",
    examples: [
      {
        japanese: "学校に行きます。",
        reading: "がっこうにいきます。",
        translation: "I go to school.",
      },
      {
        japanese: "七時に起きます。",
        reading: "しちじにおきます。",
        translation: "I get up at seven.",
      },
    ],
    cloze: { text: "学校___行きます。", answer: "に" },
    comparison:
      "に marks a destination or point in time. で marks where an action happens.",
  },
  {
    pattern: "N で V",
    meaning: "at/by means of N",
    explanation:
      "で marks the place where an action happens or the means used to do it.",
    examples: [
      {
        japanese: "図書館で勉強します。",
        reading: "としょかんでべんきょうします。",
        translation: "I study at the library.",
      },
      {
        japanese: "電車で行きます。",
        reading: "でんしゃでいきます。",
        translation: "I go by train.",
      },
    ],
    cloze: { text: "図書館___勉強します。", answer: "で" },
    comparison:
      "で marks an action location or method. に marks a destination or time.",
  },
  {
    pattern: "N へ 行きます",
    meaning: "go toward N",
    explanation: "へ marks direction. It is written へ but pronounced え.",
    examples: [
      {
        japanese: "日本へ行きます。",
        reading: "にほんへいきます。",
        translation: "I go to Japan.",
      },
      {
        japanese: "家へ帰ります。",
        reading: "いえへかえります。",
        translation: "I return home.",
      },
    ],
    cloze: { text: "日本___行きます。", answer: "へ" },
    comparison:
      "へ emphasizes direction. に is the more neutral destination marker.",
  },
  {
    pattern: "N と N",
    meaning: "N and N; with N",
    explanation:
      "と joins nouns or marks the person with whom an action is done.",
    examples: [
      {
        japanese: "パンと卵を買いました。",
        reading: "パンとたまごをかいました。",
        translation: "I bought bread and eggs.",
      },
      {
        japanese: "友達と話します。",
        reading: "ともだちとはなします。",
        translation: "I talk with a friend.",
      },
    ],
    cloze: { text: "友達___話します。", answer: "と" },
  },
  {
    pattern: "N も",
    meaning: "N too; also N",
    explanation: "も replaces は or が to add the meaning of 'also' or 'too'.",
    examples: [
      {
        japanese: "私も学生です。",
        reading: "わたしもがくせいです。",
        translation: "I am a student too.",
      },
      {
        japanese: "これもください。",
        reading: "これもください。",
        translation: "This too, please.",
      },
    ],
    cloze: {
      text: "田中さんは学生です。私___学生です。",
      answer: "も",
    },
  },
  {
    pattern: "N の N",
    meaning: "N's N; N of N",
    explanation: "の links nouns for possession, attribution, or description.",
    examples: [
      {
        japanese: "私の本です。",
        reading: "わたしのほんです。",
        translation: "It is my book.",
      },
      {
        japanese: "日本語の先生です。",
        reading: "にほんごのせんせいです。",
        translation: "It is a Japanese teacher.",
      },
    ],
    cloze: { text: "私___本です。", answer: "の" },
  },
  {
    pattern: "N から",
    meaning: "from N; because...",
    explanation: "から marks a starting point in time or space, or a reason.",
    examples: [
      {
        japanese: "九時から始まります。",
        reading: "くじからはじまります。",
        translation: "It starts from nine.",
      },
      {
        japanese: "雨ですから、行きません。",
        reading: "あめですから、いきません。",
        translation: "Because it is raining, I will not go.",
      },
    ],
    cloze: { text: "九時___始まります。", answer: "から" },
    comparison: "から marks a start point. まで marks an end point.",
  },
  {
    pattern: "N まで",
    meaning: "until/to N",
    explanation: "まで marks an end point in time or space.",
    examples: [
      {
        japanese: "五時まで働きます。",
        reading: "ごじまではたらきます。",
        translation: "I work until five.",
      },
      {
        japanese: "駅まで歩きます。",
        reading: "えきまであるきます。",
        translation: "I walk to the station.",
      },
    ],
    cloze: { text: "五時___働きます。", answer: "まで" },
  },
  {
    pattern: "A は B より ...",
    meaning: "A is more ... than B",
    explanation:
      "より marks the standard of comparison. The adjective describes A.",
    examples: [
      {
        japanese: "電車はバスより速いです。",
        reading: "でんしゃはバスよりはやいです。",
        translation: "Trains are faster than buses.",
      },
      {
        japanese: "今日は昨日より暑いです。",
        reading: "きょうはきのうよりあついです。",
        translation: "Today is hotter than yesterday.",
      },
    ],
    cloze: { text: "電車はバス___速いです。", answer: "より" },
  },
  {
    pattern: "V-て いる",
    meaning: "is doing; has become",
    explanation:
      "ている describes an ongoing action or the state that results from an action.",
    examples: [
      {
        japanese: "今、本を読んでいます。",
        reading: "いま、ほんをよんでいます。",
        translation: "I am reading a book now.",
      },
      {
        japanese: "雨が降っています。",
        reading: "あめがふっています。",
        translation: "It is raining.",
      },
    ],
    cloze: { text: "今、本を読ん___います。", answer: "で" },
  },
  {
    pattern: "V-ます stem + たい",
    meaning: "want to V",
    explanation:
      "たい expresses the speaker's desire and conjugates like an i-adjective.",
    examples: [
      {
        japanese: "水が飲みたいです。",
        reading: "みずがのみたいです。",
        translation: "I want to drink water.",
      },
      {
        japanese: "日本へ行きたいです。",
        reading: "にほんへいきたいです。",
        translation: "I want to go to Japan.",
      },
    ],
    cloze: { text: "水が飲み___です。", answer: "たい" },
  },
];

const items: readonly GrammarLearningItem[] = entries.map((entry, index) => ({
  id: `ja:grammar:particles:${String(index + 1).padStart(4, "0")}`,
  languageId: "ja",
  type: "grammar",
  collectionId: grammarParticlesMetadata.id,
  tags: ["grammar", "particles", "beginner"],
  level: "beginner",
  data: {
    pattern: entry.pattern,
    meaning: entry.meaning,
    explanation: entry.explanation,
    examples: entry.examples.map((example) => ({ ...example })),
    cloze: { ...entry.cloze },
    ...(entry.comparison === undefined ? {} : { comparison: entry.comparison }),
  },
}));

export const grammarParticlesCollection: ContentCollection<GrammarLearningItem> =
  {
    ...grammarParticlesMetadata,
    source: "builtin",
    items,
  };
