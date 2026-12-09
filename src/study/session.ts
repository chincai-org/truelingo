import type { LanguageModule } from "../languages/types";
import { evaluateExercise } from "./exercises/evaluate";
import type {
  ExerciseDefinition,
  ExerciseResponse,
  ExerciseResult,
  ExerciseType,
} from "./exercises/types";

export interface SessionItem {
  readonly itemId: string;
  readonly exercise: ExerciseDefinition;
}

export interface SessionResult {
  readonly itemId: string;
  readonly exerciseId: string;
  readonly exerciseType: ExerciseType;
  readonly correct: boolean;
  readonly answeredAt: number;
}

export interface StudySessionState {
  readonly id: string;
  readonly studySetId: string;
  readonly items: readonly SessionItem[];
  readonly index: number;
  readonly results: readonly SessionResult[];
  readonly paused: boolean;
  readonly startedAt: number;
  readonly finishedAt: number | null;
}

export interface StudySessionSummary {
  readonly totalItems: number;
  readonly answered: number;
  readonly correct: number;
  readonly incorrect: number;
  readonly accuracy: number;
  readonly missedItemIds: readonly string[];
  readonly durationMs: number;
  readonly completed: boolean;
}

export interface AnswerSessionResult {
  readonly state: StudySessionState;
  readonly result: SessionResult;
}

function requireTimestamp(value: number, label: string): void {
  if (!Number.isFinite(value)) {
    throw new TypeError(`${label} requires a finite timestamp.`);
  }
}

export function createStudySession(options: {
  readonly id: string;
  readonly studySetId: string;
  readonly items: readonly SessionItem[];
  readonly now: number;
}): StudySessionState {
  requireTimestamp(options.now, "Session creation");
  if (options.id.trim().length === 0) {
    throw new TypeError("A session requires a non-empty ID.");
  }
  if (options.studySetId.trim().length === 0) {
    throw new TypeError("A session requires a study set ID.");
  }
  return {
    id: options.id,
    studySetId: options.studySetId,
    items: [...options.items],
    index: 0,
    results: [],
    paused: false,
    startedAt: options.now,
    finishedAt: options.items.length === 0 ? options.now : null,
  };
}

export function currentSessionItem(
  state: StudySessionState,
): SessionItem | undefined {
  if (state.paused || state.finishedAt !== null) {
    return undefined;
  }
  return state.items[state.index];
}

/**
 * Evaluates one response and records it. Advancing is a separate operation so
 * the UI can reveal the answer before moving on.
 */
export function answerSession(
  state: StudySessionState,
  response: ExerciseResponse,
  language: LanguageModule,
  now: number,
): AnswerSessionResult {
  requireTimestamp(now, "Session answer");
  if (state.paused) {
    throw new Error("The session is paused.");
  }
  if (state.finishedAt !== null) {
    throw new Error("The session is complete.");
  }
  const current = currentSessionItem(state);
  if (current === undefined) {
    throw new Error("The session has no current item.");
  }
  if (state.results.some((result) => result.itemId === current.itemId)) {
    throw new Error("The current item has already been answered.");
  }

  const evaluated: ExerciseResult = evaluateExercise(
    current.exercise,
    response,
    language,
  );
  const result: SessionResult = {
    itemId: current.itemId,
    exerciseId: current.exercise.id,
    exerciseType: current.exercise.type,
    correct: evaluated.correct,
    answeredAt: now,
  };
  return {
    state: { ...state, results: [...state.results, result] },
    result,
  };
}

export function advanceSession(
  state: StudySessionState,
  now: number,
): StudySessionState {
  requireTimestamp(now, "Session advance");
  if (state.paused || state.finishedAt !== null) {
    return state;
  }
  const nextIndex = state.index + 1;
  if (nextIndex >= state.items.length) {
    return { ...state, index: state.items.length, finishedAt: now };
  }
  return { ...state, index: nextIndex };
}

export function pauseSession(state: StudySessionState): StudySessionState {
  return state.paused || state.finishedAt !== null
    ? state
    : { ...state, paused: true };
}

export function resumeSession(state: StudySessionState): StudySessionState {
  return state.finishedAt === null ? { ...state, paused: false } : state;
}

export function retryMissedSession(
  state: StudySessionState,
  options: { readonly id: string; readonly now: number },
): StudySessionState | undefined {
  requireTimestamp(options.now, "Session retry");
  const missed = new Set(
    state.results
      .filter((result) => !result.correct)
      .map((result) => result.itemId),
  );
  if (missed.size === 0) {
    return undefined;
  }
  const items = state.items.filter((item) => missed.has(item.itemId));
  if (items.length === 0) {
    return undefined;
  }
  return createStudySession({
    id: options.id,
    studySetId: state.studySetId,
    items,
    now: options.now,
  });
}

export function summarizeSession(
  state: StudySessionState,
  now: number = state.finishedAt ?? state.startedAt,
): StudySessionSummary {
  requireTimestamp(now, "Session summary");
  const answered = state.results.length;
  const correct = state.results.filter((result) => result.correct).length;
  const missed: string[] = [];
  const seenMissed = new Set<string>();
  for (const result of state.results) {
    if (result.correct || seenMissed.has(result.itemId)) {
      continue;
    }
    seenMissed.add(result.itemId);
    missed.push(result.itemId);
  }
  return {
    totalItems: state.items.length,
    answered,
    correct,
    incorrect: answered - correct,
    accuracy: answered === 0 ? 0 : correct / answered,
    missedItemIds: missed,
    durationMs: Math.max(0, (state.finishedAt ?? now) - state.startedAt),
    completed: state.finishedAt !== null || state.index >= state.items.length,
  };
}
