import type { ContentCategory, ContentItem } from "../content/types";

export interface AnswerContext {
  readonly category?: ContentCategory;
  /**
   * "kana" means the accepted answer is a reading, so kana input may be
   * compared with a romaji answer. "text" disables that reverse conversion.
   */
  readonly answerType?: "kana" | "text";
}

export interface AnswerResult {
  readonly correct: boolean;
  readonly normalizedInput: string;
  readonly matchedAnswer?: string;
}

export interface LanguageCapabilities {
  readonly writingSystems: readonly string[];
  readonly inputConversion: boolean;
  readonly answerChecking: boolean;
  readonly conjugation?: boolean;
  readonly numberReading?: boolean;
  readonly furigana?: boolean;
}

export interface FuriganaSegment {
  /** Base text. When reading is present, this is the annotated portion. */
  readonly text: string;
  readonly reading?: string;
}

export interface PitchAccentFormat {
  /** One H (high) or L (low) entry per mora. */
  readonly morae: readonly ("H" | "L")[];
  /** Human-readable contour, for example "low–high–low (3 morae)". */
  readonly description: string;
}

export type ConjugationWordClass =
  | "godan"
  | "ichidan"
  | "irregular"
  | "i-adjective"
  | "na-adjective";

export interface InputConversionOptions {
  /**
   * When false, keep a trailing character that may still become part of a
   * longer syllable unconverted. Defaults to true.
   */
  readonly finalize?: boolean;
}

export interface LanguageModule {
  readonly id: string;
  readonly name: string;
  readonly nativeName: string;
  readonly direction: "ltr" | "rtl";
  readonly capabilities: LanguageCapabilities;

  normalizeInput(input: string): string;

  checkAnswer(
    input: string,
    acceptedAnswers: readonly string[],
    context?: AnswerContext,
  ): AnswerResult;

  convertInput?(input: string, options?: InputConversionOptions): string;

  /**
   * Kana text a speech engine can read for an item, or `undefined` when the
   * content supplies no safe reading. Japanese supplies readings for kanji.
   */
  speechText?(item: ContentItem): string | undefined;

  /** Strips source-specific notation from a reading before it is displayed. */
  displayReading?(reading: string): string;

  /** Parses content-supplied pitch-accent notation for display. */
  formatPitchAccent?(value: string | undefined): PitchAccentFormat | undefined;

  /**
   * Language-specific capabilities are optional so the core and a future
   * language module only implement what that language actually has.
   */
  conjugateVerb?(dictionaryForm: string, form: string): string | undefined;

  conjugateAdjective?(
    word: string,
    wordClass: "i-adjective" | "na-adjective",
    form: string,
  ): string | undefined;

  readNumber?(value: number): string | undefined;

  readCounter?(value: number, counter: string): string | undefined;

  parseFurigana?(text: string): readonly FuriganaSegment[];

  /**
   * Optional canonical form for local reference search. It must not change
   * meaning; it only folds script/width/case.
   */
  foldForSearch?(text: string): string;
}
