export const CONTENT_CATEGORIES = [
  "kana",
  "kanji",
  "vocabulary",
  "grammar",
  "conjugation",
  "counter",
  "sentence",
  "reading",
  "custom",
] as const;

export type ContentCategory = (typeof CONTENT_CATEGORIES)[number];

export const CONTENT_CATEGORY_LABELS: Readonly<
  Record<ContentCategory, string>
> = {
  kana: "Kana",
  kanji: "Kanji",
  vocabulary: "Vocabulary",
  grammar: "Grammar",
  conjugation: "Conjugation",
  counter: "Numbers and counters",
  sentence: "Sentences",
  reading: "Reading",
  custom: "Custom",
};

export const CONTENT_ITEM_TYPES = CONTENT_CATEGORIES;

export type ContentItemType = (typeof CONTENT_ITEM_TYPES)[number];

export const CONTENT_MANIFEST_VERSION = 1;

/**
 * Language metadata is separate from content. The core never assumes a
 * particular script, reading system, or writing direction.
 */
export interface Language {
  readonly id: string;
  readonly name: string;
  readonly nativeName: string;
  readonly direction: "ltr" | "rtl";
}

export interface MediaReference {
  readonly path: string;
  readonly kind: "audio" | "image" | "video" | "other";
  readonly mimeType?: string;
  readonly alt?: string;
}

export interface LearningItem<TData = unknown, TType extends string = string> {
  /**
   * Stable, globally unique ID. Persisted progress references this value, so
   * migrated IDs must never be regenerated on startup.
   */
  readonly id: string;
  readonly languageId: string;
  readonly type: TType;
  readonly collectionId: string;
  readonly tags: readonly string[];
  readonly level?: string;
  readonly difficulty?: number;
  readonly source?: string;
  readonly relatedItemIds?: readonly string[];
  readonly media?: readonly MediaReference[];
  readonly data: TData;
}

export interface ContentCollection<TItem extends LearningItem = ContentItem> {
  readonly id: string;
  readonly languageId: string;
  readonly category: ContentCategory;
  readonly name: string;
  readonly description?: string;
  readonly source: "builtin" | "imported";
  readonly version: string;
  readonly attribution?: string;
  readonly license?: string;
  /** Original source metadata preserved during migration. */
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly items: readonly TItem[];
}

export const KANA_GROUPS = [
  "basic",
  "dakuten",
  "handakuten",
  "combination",
  "small",
] as const;

export type KanaGroup = (typeof KANA_GROUPS)[number];

export interface KanaItemData {
  readonly character: string;
  readonly romaji: readonly string[];
  readonly script: "hiragana" | "katakana";
  readonly group?: KanaGroup;
}

export interface KanjiExample {
  readonly word: string;
  readonly reading?: string;
  readonly meaning: string;
}

export interface KanjiItemData {
  readonly character: string;
  readonly onyomi: readonly string[];
  readonly kunyomi: readonly string[];
  readonly meanings: readonly string[];
  readonly strokeCount?: number;
  readonly radicals?: readonly string[];
  readonly components?: readonly string[];
  readonly examples?: readonly KanjiExample[];
}
export interface VocabularyExample {
  /** Language-neutral example text. */
  readonly text?: string;
  readonly word?: string;
  readonly reading?: string;
  readonly translation: string;
}
export interface VocabularyItemData {
  readonly word: string;
  readonly reading?: string;
  /** Alternate readings preserved from the source dataset. */
  readonly readings?: readonly string[];
  readonly meanings: readonly string[];
  readonly partOfSpeech?: readonly string[];
  /**
   * Optional pitch-accent reference supplied by content, for example "LHL".
   * TrueLingo does not generate pitch-accent data.
   */
  readonly pitchAccent?: string;
  readonly examples?: readonly VocabularyExample[];
}

export interface GrammarExample {
  /** Language-neutral example text. */
  readonly text?: string;
  readonly reading?: string;
  readonly translation: string;
}

export interface GrammarCloze {
  readonly text: string;
  readonly answer: string;
}

export interface GrammarItemData {
  readonly pattern: string;
  readonly meaning: string;
  readonly explanation?: string;
  readonly examples?: readonly GrammarExample[];
  readonly cloze?: GrammarCloze;
  /** Optional contrast with a related pattern. */
  readonly comparison?: string;
}

export const CONJUGATION_WORD_CLASSES = [
  "godan",
  "ichidan",
  "irregular",
  "i-adjective",
  "na-adjective",
] as const;

export type ConjugationWordClass = (typeof CONJUGATION_WORD_CLASSES)[number];

export interface ConjugationItemData {
  readonly dictionaryForm: string;
  readonly reading: string;
  readonly meanings: readonly string[];
  readonly wordClass: ConjugationWordClass;
  /** Machine-readable form key, such as "te" or "past". */
  readonly form: string;
  readonly formLabel: string;
  readonly value: string;
  readonly valueReading?: string;
  readonly examples?: readonly VocabularyExample[];
}

export interface CounterItemData {
  readonly value: number;
  /** Empty for a plain number. */
  readonly counter?: string;
  readonly reading: string;
  readonly numberReading?: string;
  readonly meanings: readonly string[];
  readonly usage?: string;
}

export interface SentenceBlank {
  readonly text: string;
  readonly answer: string;
}

export interface SentenceItemData {
  readonly text: string;
  readonly reading?: string;
  /** Inline furigana annotation, for example 私[わたし]は学生[がくせい]です。 */
  readonly furigana?: string;
  readonly translation: string;
  readonly notes?: string;
  readonly tokens?: readonly string[];
  readonly blank?: SentenceBlank;
}

export interface ReadingQuestion {
  readonly prompt: string;
  readonly choices: readonly string[];
  /** Zero-based index into choices. */
  readonly answerIndex: number;
  readonly explanation?: string;
}

export interface ReadingItemData {
  readonly title: string;
  readonly text: string;
  readonly reading?: string;
  readonly furigana?: string;
  readonly translation: string;
  readonly question: ReadingQuestion;
}

export type CustomItemData = Readonly<Record<string, unknown>>;

export type KanaLearningItem = LearningItem<KanaItemData, "kana">;
export type KanjiLearningItem = LearningItem<KanjiItemData, "kanji">;
export type VocabularyLearningItem = LearningItem<
  VocabularyItemData,
  "vocabulary"
>;
export type GrammarLearningItem = LearningItem<GrammarItemData, "grammar">;
export type ConjugationLearningItem = LearningItem<
  ConjugationItemData,
  "conjugation"
>;
export type CounterLearningItem = LearningItem<CounterItemData, "counter">;
export type SentenceLearningItem = LearningItem<SentenceItemData, "sentence">;
export type ReadingLearningItem = LearningItem<ReadingItemData, "reading">;
export type CustomLearningItem = LearningItem<CustomItemData, "custom">;

export type ContentItem =
  | KanaLearningItem
  | KanjiLearningItem
  | VocabularyLearningItem
  | GrammarLearningItem
  | ConjugationLearningItem
  | CounterLearningItem
  | SentenceLearningItem
  | ReadingLearningItem
  | CustomLearningItem;

export interface ContentManifestEntry {
  readonly id: string;
  readonly languageId: string;
  readonly category: ContentCategory;
  readonly name: string;
  readonly description?: string;
  readonly version: string;
  /** Optional attribution carried into the loaded collection. */
  readonly attribution?: string;
  /** Optional license identifier carried into the loaded collection. */
  readonly license?: string;
  /**
   * Optional graded-deck level (for example `N5` or `A1`). Catalog summaries
   * expose it before the deck is loaded, so level navigation never needs a
   * separate hand-maintained ID map.
   */
  readonly level?: string;
  /**
   * Logical, relative content path. Web builds map it to a dynamic import;
   * standalone builds map it to an inlined module.
   */
  readonly contentPath: string;
  readonly itemCount?: number;
}

export interface ContentManifest {
  readonly version: typeof CONTENT_MANIFEST_VERSION;
  readonly collections: readonly ContentManifestEntry[];
}

export interface ContentPack {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description?: string;
  readonly author?: string;
  readonly license?: string;
  readonly languageIds: readonly string[];
  readonly collectionIds: readonly string[];
}

export interface ContentFilter {
  readonly languageId?: string;
  readonly category?: ContentCategory;
  readonly level?: string;
  readonly tag?: string;
  readonly type?: ContentItemType;
}
