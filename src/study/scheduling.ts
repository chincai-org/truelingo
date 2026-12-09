import { normalizeStudySettings } from "./settings";
import type { ProgressStatus, StudySettings } from "./types";

export interface SchedulingProgress {
  readonly dueAt: string | null;
  readonly intervalDays: number;
  readonly easeFactor: number;
  readonly repetitions: number;
  readonly lapses: number;
  readonly deferredNextSession: boolean;
}

export interface SchedulingResult {
  readonly status: ProgressStatus;
  readonly dueAt: string | null;
  readonly intervalDays: number;
  readonly easeFactor: number;
  readonly repetitions: number;
  readonly lapses: number;
  readonly deferredNextSession: boolean;
}

const DEFAULT_EASE = 2.5;
const MINIMUM_EASE = 1.3;
const MINUTES_TO_MS = 60_000;
const DAYS_TO_MS = 86_400_000;

// These caps keep every computed due date inside JavaScript's Date range.
export const MAX_SRS_INTERVAL_DAYS = 36_500;
export const MAX_SRS_EASE_FACTOR = 5;

function dueFromNow(now: number, milliseconds: number): string {
  return new Date(now + milliseconds).toISOString();
}

function dueFromMinutes(now: number, minutes: number): string {
  return dueFromNow(now, Math.max(1, minutes) * MINUTES_TO_MS);
}

function dueFromDays(now: number, days: number): string {
  return dueFromNow(now, Math.trunc(days) * DAYS_TO_MS);
}

function withoutDue(base: Omit<SchedulingResult, "dueAt">): SchedulingResult {
  return { ...base, dueAt: null };
}

/**
 * Port of the original `review_card` SQL function. The caller supplies the
 * previous progress and timestamp; this function never reads a clock.
 */
export function scheduleReview(
  previous: SchedulingProgress | undefined,
  correct: boolean,
  inputSettings: StudySettings,
  now: number,
): SchedulingResult {
  if (!Number.isFinite(now)) {
    throw new TypeError("Scheduling requires a finite timestamp.");
  }

  const settings = normalizeStudySettings(inputSettings);
  const mode = settings.reviewMode;
  const rawEase = previous?.easeFactor ?? DEFAULT_EASE;
  const rawInterval = previous?.intervalDays ?? 0;
  const previousEase = Number.isFinite(rawEase)
    ? Math.min(MAX_SRS_EASE_FACTOR, Math.max(MINIMUM_EASE, rawEase))
    : DEFAULT_EASE;
  const previousInterval = Number.isFinite(rawInterval)
    ? Math.min(MAX_SRS_INTERVAL_DAYS, Math.max(0, rawInterval))
    : 0;
  const previousRepetitions = previous?.repetitions ?? 0;
  const previousLapses = previous?.lapses ?? 0;

  if (correct) {
    const repetitions = previousRepetitions + 1;
    const base = {
      status: "correct" as const,
      intervalDays: 0,
      easeFactor: previousEase,
      repetitions,
      lapses: previousLapses,
      deferredNextSession: false,
    };

    if (mode === "simple") {
      switch (settings.correctBehavior) {
        case "next_session":
          return {
            ...withoutDue(base),
            deferredNextSession: true,
          };
        case "next_day":
          return { ...base, dueAt: dueFromDays(now, 1) };
        case "constant":
          return {
            ...base,
            dueAt: dueFromMinutes(now, settings.correctDelayMinutes),
          };
        case "never":
          return withoutDue(base);
      }
    }

    if (mode === "once" || mode === "wrong_only") {
      return { ...withoutDue(base), intervalDays: previousInterval };
    }

    if (repetitions === 1) {
      return { ...base, intervalDays: 1, dueAt: dueFromDays(now, 1) };
    }
    if (repetitions === 2) {
      return { ...base, intervalDays: 3, dueAt: dueFromDays(now, 3) };
    }

    const intervalDays = Math.min(
      MAX_SRS_INTERVAL_DAYS,
      Math.max(1, Math.round(previousInterval * previousEase)),
    );
    return {
      ...base,
      intervalDays,
      dueAt: dueFromDays(now, intervalDays),
    };
  }

  const base = {
    status: "incorrect" as const,
    intervalDays: 0,
    easeFactor: Math.max(MINIMUM_EASE, previousEase - 0.2),
    repetitions: 0,
    lapses: previousLapses + 1,
    deferredNextSession: false,
  };

  if (mode === "simple") {
    switch (settings.wrongBehavior) {
      case "next_session":
        return { ...withoutDue(base), deferredNextSession: true };
      case "next_day":
        return { ...base, dueAt: dueFromDays(now, 1) };
      case "constant":
        return {
          ...base,
          dueAt: dueFromMinutes(now, settings.wrongDelayMinutes),
        };
      case "never":
        return withoutDue(base);
    }
  }

  if (mode === "once") {
    return withoutDue(base);
  }

  return { ...base, dueAt: dueFromMinutes(now, settings.wrongRetryMinutes) };
}
