import type { ContentCategory, MediaReference } from "../../content/types";

export const EXERCISE_TYPES = [
  "flashcard",
  "typed",
  "multiple-choice",
  "matching",
  "fill-blank",
  "cloze",
  "translation",
  "sentence-ordering",
  "listening",
  "dictation",
  "audio-comprehension",
  "comprehension",
  "writing",
  "recognition",
] as const;

export type ExerciseType = (typeof EXERCISE_TYPES)[number];

export interface ExerciseChoice {
  readonly id: string;
  readonly label: string;
}

export interface ExercisePair {
  readonly id: string;
  readonly left: string;
  readonly right: string;
}

export interface TextExerciseAnswer {
  readonly kind: "text";
  readonly accepted: readonly string[];
  readonly answerType?: "kana" | "text";
}

export interface ChoiceExerciseAnswer {
  readonly kind: "choice";
  readonly correctChoiceIds: readonly string[];
}

export interface MatchingExerciseAnswer {
  readonly kind: "matching";
  readonly pairs: readonly ExercisePair[];
}

export interface OrderExerciseAnswer {
  readonly kind: "order";
  readonly tokens: readonly string[];
}

export interface RevealExerciseAnswer {
  readonly kind: "reveal";
  readonly answers: readonly string[];
}

export type ExerciseAnswer =
  | TextExerciseAnswer
  | ChoiceExerciseAnswer
  | MatchingExerciseAnswer
  | OrderExerciseAnswer
  | RevealExerciseAnswer;

/**
 * Data-only exercise definition. Evaluation and rendering live outside the
 * content model, so exercises stay independent of content categories.
 */
export interface ExerciseDefinition {
  readonly id: string;
  readonly itemId: string;
  readonly collectionId: string;
  readonly type: ExerciseType;
  readonly prompt: string;
  readonly instructions: string;
  readonly answer: ExerciseAnswer;
  readonly choices?: readonly ExerciseChoice[];
  readonly pairs?: readonly ExercisePair[];
  readonly tokens?: readonly string[];
  readonly rightOptions?: readonly string[];
  readonly media?: readonly MediaReference[];
  readonly hint?: string;
  readonly promptFurigana?: string;
  readonly passage?: string;
  readonly passageFurigana?: string;
  readonly explanation?: string;
}

/**
 * Listening and dictation require audio. The required media array makes the
 * availability rule visible to the renderer instead of relying on item data.
 */
export interface AudioExerciseDefinition extends ExerciseDefinition {
  readonly type: "listening" | "dictation" | "audio-comprehension";
  readonly media: readonly MediaReference[];
}

/**
 * Writing exercises carry the expected text so the UI can render a dedicated
 * writing prompt. The current implementation uses text input; a later
 * handwriting/canvas surface can reuse the same definition.
 */
export interface WritingExerciseDefinition extends ExerciseDefinition {
  readonly type: "writing";
  readonly expected: string;
}

export type ExerciseResponse =
  | { readonly kind: "text"; readonly value: string }
  | { readonly kind: "choice"; readonly choiceIds: readonly string[] }
  | {
      readonly kind: "matching";
      readonly matches: readonly {
        readonly pairId: string;
        readonly right: string;
      }[];
    }
  | { readonly kind: "order"; readonly tokens: readonly string[] }
  | { readonly kind: "reveal"; readonly correct: boolean };

export interface ExerciseResult {
  readonly correct: boolean;
  readonly normalizedInput?: string;
  readonly expectedAnswers?: readonly string[];
  readonly feedback?: string;
}

export interface ExerciseExample {
  readonly text: string;
  readonly reading?: string;
  readonly translation?: string;
}

export interface ExerciseBlank {
  readonly text: string;
  readonly answer: string;
}

export interface ExercisePairSeed {
  readonly left: string;
  readonly right: string;
}

export interface ExerciseQuestion {
  readonly prompt: string;
  readonly choices: readonly string[];
  readonly answerIndex: number;
  readonly explanation?: string;
}

export interface ExercisePassage {
  readonly text: string;
  readonly furigana?: string;
}

export interface ExerciseWritingTarget {
  readonly prompt: string;
  readonly expected: string;
}

/**
 * Category-neutral view of a learning item. Category adapters choose which
 * fields are real content; generators never guess fields from arbitrary data.
 */
export interface ExerciseSource {
  readonly itemId: string;
  readonly collectionId: string;
  readonly category: ContentCategory;
  readonly languageId: string;
  readonly primary: string;
  readonly readings: readonly string[];
  readonly meanings: readonly string[];
  readonly translations: readonly string[];
  readonly examples: readonly ExerciseExample[];
  readonly media: readonly MediaReference[];
  readonly answerType?: "kana" | "text";
  readonly blank?: ExerciseBlank;
  readonly pairs?: readonly ExercisePairSeed[];
  readonly tokens?: readonly string[];
  readonly furigana?: string;
  readonly passage?: ExercisePassage;
  readonly question?: ExerciseQuestion;
  readonly writing?: ExerciseWritingTarget;
}
