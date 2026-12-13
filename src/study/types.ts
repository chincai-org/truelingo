import type { ExerciseDefinition, ExerciseType } from "./exercises/types";

export const STUDY_REVIEW_MODES = [
  "srs",
  "once",
  "wrong_only",
  "simple",
] as const;

export type StudyReviewMode = (typeof STUDY_REVIEW_MODES)[number];

export const STUDY_BEHAVIORS = [
  "never",
  "next_session",
  "next_day",
  "constant",
] as const;

export type StudyBehavior = (typeof STUDY_BEHAVIORS)[number];

/**
 * Settings mirror the original study-set settings object. Every field
 * has an explicit default so old backups and partial imports keep working.
 */
export interface StudySettings {
  readonly reviewMode: StudyReviewMode;
  readonly exerciseType: ExerciseType;
  readonly wrongRetryMinutes: number;
  readonly shuffle: boolean;
  readonly showReadingFirst: boolean;
  readonly autoSubmission: boolean;
  readonly showDefinitionAfterCorrect: boolean;
  readonly correctBehavior: StudyBehavior;
  readonly wrongBehavior: StudyBehavior;
  readonly correctDelayMinutes: number;
  readonly wrongDelayMinutes: number;
  readonly collectRandomly: boolean;
}

export const DEFAULT_STUDY_SETTINGS: StudySettings = Object.freeze({
  reviewMode: "srs",
  exerciseType: "typed",
  wrongRetryMinutes: 10,
  shuffle: true,
  showReadingFirst: false,
  autoSubmission: true,
  showDefinitionAfterCorrect: false,
  correctBehavior: "never",
  wrongBehavior: "next_session",
  correctDelayMinutes: 10,
  wrongDelayMinutes: 10,
  collectRandomly: true,
});

export type ProgressStatus = "correct" | "incorrect";

export interface StudyCard {
  readonly itemId: string;
  readonly collectionId: string;
  /** Language of the item, which may differ from the active interface language. */
  readonly languageId: string;
  readonly prompt: string;
  readonly answers: readonly string[];
  readonly meaning: string;
  readonly exercise: ExerciseDefinition;
  readonly answerType?: "kana";
  readonly level?: string;
  readonly seen: boolean;
  readonly previousStatus?: ProgressStatus;
}

export interface StudyStats {
  readonly totalCards: number;
  readonly seenCards: number;
  readonly correctCards: number;
}

export interface StudyQueue {
  readonly studySetId: string;
  readonly studySetName: string;
  readonly collectionNames: readonly string[];
  readonly settings: StudySettings;
  readonly cards: readonly StudyCard[];
  readonly stats: StudyStats;
}
