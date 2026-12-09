import { EXERCISE_TYPES, type ExerciseType } from "./exercises/types";
import {
  DEFAULT_STUDY_SETTINGS,
  STUDY_BEHAVIORS,
  STUDY_REVIEW_MODES,
  type StudyBehavior,
  type StudyReviewMode,
  type StudySettings,
} from "./types";

export const MAX_DELAY_MINUTES = 10_080;
export const MAX_RETRY_MINUTES = 1_440;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function boolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function positiveMinutes(
  value: unknown,
  fallback: number,
  maximum: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(maximum, Math.max(1, Math.round(value)));
}

function mode(value: unknown): StudyReviewMode {
  return (STUDY_REVIEW_MODES as readonly unknown[]).includes(value)
    ? (value as StudyReviewMode)
    : DEFAULT_STUDY_SETTINGS.reviewMode;
}

function exerciseType(value: unknown): ExerciseType {
  return (EXERCISE_TYPES as readonly unknown[]).includes(value)
    ? (value as ExerciseType)
    : DEFAULT_STUDY_SETTINGS.exerciseType;
}

function behavior(value: unknown, fallback: StudyBehavior): StudyBehavior {
  return (STUDY_BEHAVIORS as readonly unknown[]).includes(value)
    ? (value as StudyBehavior)
    : fallback;
}

/**
 * Converts untrusted settings (a form, an old backup, or imported content)
 * into a complete settings object. Unknown fields are dropped.
 */
export function normalizeStudySettings(value: unknown): StudySettings {
  const record = isRecord(value) ? value : {};

  return {
    reviewMode: mode(record.reviewMode),
    exerciseType: exerciseType(record.exerciseType),
    wrongRetryMinutes: positiveMinutes(
      record.wrongRetryMinutes,
      DEFAULT_STUDY_SETTINGS.wrongRetryMinutes,
      MAX_RETRY_MINUTES,
    ),
    shuffle: boolean(record.shuffle, DEFAULT_STUDY_SETTINGS.shuffle),
    showReadingFirst: boolean(
      record.showReadingFirst,
      DEFAULT_STUDY_SETTINGS.showReadingFirst,
    ),
    autoSubmission: boolean(
      record.autoSubmission,
      DEFAULT_STUDY_SETTINGS.autoSubmission,
    ),
    showDefinitionAfterCorrect: boolean(
      record.showDefinitionAfterCorrect,
      DEFAULT_STUDY_SETTINGS.showDefinitionAfterCorrect,
    ),
    correctBehavior: behavior(
      record.correctBehavior,
      DEFAULT_STUDY_SETTINGS.correctBehavior,
    ),
    wrongBehavior: behavior(
      record.wrongBehavior,
      DEFAULT_STUDY_SETTINGS.wrongBehavior,
    ),
    correctDelayMinutes: positiveMinutes(
      record.correctDelayMinutes,
      DEFAULT_STUDY_SETTINGS.correctDelayMinutes,
      MAX_DELAY_MINUTES,
    ),
    wrongDelayMinutes: positiveMinutes(
      record.wrongDelayMinutes,
      DEFAULT_STUDY_SETTINGS.wrongDelayMinutes,
      MAX_DELAY_MINUTES,
    ),
    collectRandomly: boolean(
      record.collectRandomly,
      DEFAULT_STUDY_SETTINGS.collectRandomly,
    ),
  };
}
