import {
  conjugateJapaneseAdjective,
  conjugateJapaneseVerb,
} from "../../languages/japanese";
import type {
  ConjugationLearningItem,
  ConjugationWordClass,
  ContentCollection,
} from "../types";
import { conjugationCoreMetadata } from "./conjugation.meta";

interface FormDefinition {
  readonly form: string;
  readonly label: string;
}

const VERB_FORMS: readonly FormDefinition[] = [
  { form: "masu", label: "Polite present" },
  { form: "masen", label: "Polite negative" },
  { form: "mashita", label: "Polite past" },
  { form: "nai", label: "Plain negative" },
  { form: "te", label: "Te-form" },
  { form: "ta", label: "Plain past" },
  { form: "potential", label: "Potential" },
  { form: "passive", label: "Passive" },
  { form: "causative", label: "Causative" },
  { form: "conditional", label: "Conditional" },
  { form: "volitional", label: "Volitional" },
];

const ADJECTIVE_FORMS: readonly FormDefinition[] = [
  { form: "present-polite", label: "Polite present" },
  { form: "past-polite", label: "Polite past" },
  { form: "negative-polite", label: "Polite negative" },
  { form: "past-negative-polite", label: "Polite past negative" },
  { form: "te", label: "Te-form" },
  { form: "conditional", label: "Conditional" },
  { form: "adverb", label: "Adverb" },
  { form: "noun", label: "Noun form" },
];

interface VerbEntry {
  readonly dictionaryForm: string;
  readonly reading: string;
  readonly meanings: readonly string[];
  readonly wordClass: "godan" | "ichidan" | "irregular";
  readonly slug: string;
  readonly forms?: readonly string[];
}

const VERBS: readonly VerbEntry[] = [
  {
    dictionaryForm: "書く",
    reading: "かく",
    meanings: ["to write"],
    wordClass: "godan",
    slug: "kaku",
  },
  {
    dictionaryForm: "話す",
    reading: "はなす",
    meanings: ["to speak", "to talk"],
    wordClass: "godan",
    slug: "hanasu",
  },
  {
    dictionaryForm: "待つ",
    reading: "まつ",
    meanings: ["to wait"],
    wordClass: "godan",
    slug: "matsu",
  },
  {
    dictionaryForm: "読む",
    reading: "よむ",
    meanings: ["to read"],
    wordClass: "godan",
    slug: "yomu",
  },
  {
    dictionaryForm: "泳ぐ",
    reading: "およぐ",
    meanings: ["to swim"],
    wordClass: "godan",
    slug: "oyogu",
  },
  {
    dictionaryForm: "遊ぶ",
    reading: "あそぶ",
    meanings: ["to play"],
    wordClass: "godan",
    slug: "asobu",
  },
  {
    dictionaryForm: "食べる",
    reading: "たべる",
    meanings: ["to eat"],
    wordClass: "ichidan",
    slug: "taberu",
  },
  {
    dictionaryForm: "見る",
    reading: "みる",
    meanings: ["to see", "to watch"],
    wordClass: "ichidan",
    slug: "miru",
  },
  {
    dictionaryForm: "起きる",
    reading: "おきる",
    meanings: ["to get up", "to wake up"],
    wordClass: "ichidan",
    slug: "okiru",
  },
  {
    dictionaryForm: "する",
    reading: "する",
    meanings: ["to do"],
    wordClass: "irregular",
    slug: "suru",
  },
  {
    dictionaryForm: "来る",
    reading: "くる",
    meanings: ["to come"],
    wordClass: "irregular",
    slug: "kuru",
  },
  {
    dictionaryForm: "行く",
    reading: "いく",
    meanings: ["to go"],
    wordClass: "irregular",
    slug: "iku",
  },
  {
    dictionaryForm: "ある",
    reading: "ある",
    meanings: ["to exist", "to have"],
    wordClass: "irregular",
    slug: "aru",
    forms: [
      "masu",
      "masen",
      "mashita",
      "nai",
      "nakatta",
      "te",
      "ta",
      "conditional",
    ],
  },
];

interface AdjectiveEntry {
  readonly word: string;
  readonly reading: string;
  readonly meanings: readonly string[];
  readonly wordClass: "i-adjective" | "na-adjective";
  readonly slug: string;
}

const ADJECTIVES: readonly AdjectiveEntry[] = [
  {
    word: "高い",
    reading: "たかい",
    meanings: ["expensive", "tall"],
    wordClass: "i-adjective",
    slug: "takai",
  },
  {
    word: "安い",
    reading: "やすい",
    meanings: ["cheap"],
    wordClass: "i-adjective",
    slug: "yasui",
  },
  {
    word: "新しい",
    reading: "あたらしい",
    meanings: ["new"],
    wordClass: "i-adjective",
    slug: "atarashii",
  },
  {
    word: "面白い",
    reading: "おもしろい",
    meanings: ["interesting", "funny"],
    wordClass: "i-adjective",
    slug: "omoshiroi",
  },
  {
    word: "いい",
    reading: "いい",
    meanings: ["good"],
    wordClass: "i-adjective",
    slug: "ii",
  },
  {
    word: "かわいい",
    reading: "かわいい",
    meanings: ["cute"],
    wordClass: "i-adjective",
    slug: "kawaii",
  },
  {
    word: "静か",
    reading: "しずか",
    meanings: ["quiet"],
    wordClass: "na-adjective",
    slug: "shizuka",
  },
  {
    word: "便利",
    reading: "べんり",
    meanings: ["convenient"],
    wordClass: "na-adjective",
    slug: "benri",
  },
  {
    word: "元気",
    reading: "げんき",
    meanings: ["healthy", "energetic"],
    wordClass: "na-adjective",
    slug: "genki",
  },
  {
    word: "有名",
    reading: "ゆうめい",
    meanings: ["famous"],
    wordClass: "na-adjective",
    slug: "yuumei",
  },
];

function required(value: string | undefined, label: string): string {
  if (value === undefined) {
    throw new Error(`Missing conjugation for ${label}.`);
  }
  return value;
}

function verbItem(
  verb: VerbEntry,
  definition: FormDefinition,
): ConjugationLearningItem {
  return {
    id: `ja:conjugation:${verb.slug}:${definition.form}`,
    languageId: "ja",
    type: "conjugation",
    collectionId: conjugationCoreMetadata.id,
    tags: ["conjugation", "verb", verb.wordClass],
    level: "beginner",
    data: {
      dictionaryForm: verb.dictionaryForm,
      reading: verb.reading,
      meanings: [...verb.meanings],
      wordClass: verb.wordClass,
      form: definition.form,
      formLabel: definition.label,
      value: required(
        conjugateJapaneseVerb(verb.dictionaryForm, definition.form),
        `${verb.dictionaryForm} ${definition.form}`,
      ),
      valueReading: required(
        conjugateJapaneseVerb(verb.reading, definition.form),
        `${verb.reading} ${definition.form}`,
      ),
    },
  };
}

function adjectiveItem(
  adjective: AdjectiveEntry,
  definition: FormDefinition,
): ConjugationLearningItem {
  return {
    id: `ja:conjugation:${adjective.slug}:${definition.form}`,
    languageId: "ja",
    type: "conjugation",
    collectionId: conjugationCoreMetadata.id,
    tags: ["conjugation", adjective.wordClass],
    level: "beginner",
    data: {
      dictionaryForm: adjective.word,
      reading: adjective.reading,
      meanings: [...adjective.meanings],
      wordClass: adjective.wordClass as ConjugationWordClass,
      form: definition.form,
      formLabel: definition.label,
      value: required(
        conjugateJapaneseAdjective(
          adjective.word,
          adjective.wordClass,
          definition.form,
        ),
        `${adjective.word} ${definition.form}`,
      ),
      valueReading: required(
        conjugateJapaneseAdjective(
          adjective.reading,
          adjective.wordClass,
          definition.form,
        ),
        `${adjective.reading} ${definition.form}`,
      ),
    },
  };
}

const items: readonly ConjugationLearningItem[] = [
  ...VERBS.flatMap((verb) => {
    const allowed = verb.forms;
    return VERB_FORMS.filter(
      (definition) =>
        allowed === undefined || allowed.includes(definition.form),
    ).map((definition) => verbItem(verb, definition));
  }),
  ...ADJECTIVES.flatMap((adjective) =>
    ADJECTIVE_FORMS.map((definition) => adjectiveItem(adjective, definition)),
  ),
];

export const conjugationCoreCollection: ContentCollection<ConjugationLearningItem> =
  {
    ...conjugationCoreMetadata,
    source: "builtin",
    items,
  };
