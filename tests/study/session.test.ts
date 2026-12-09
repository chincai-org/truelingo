import { describe, expect, it } from "vitest";
import { japaneseLanguage } from "../../src/languages/japanese";
import type { ExerciseDefinition } from "../../src/study/exercises";
import {
  advanceSession,
  answerSession,
  createStudySession,
  currentSessionItem,
  pauseSession,
  resumeSession,
  retryMissedSession,
  summarizeSession,
} from "../../src/study/session";

const NOW = Date.parse("2026-01-01T00:00:00.000Z");

function typed(itemId: string): ExerciseDefinition {
  return {
    id: `${itemId}:typed`,
    itemId,
    collectionId: "collection",
    type: "typed",
    prompt: itemId,
    instructions: "Type the answer.",
    answer: { kind: "text", accepted: ["はい"] },
  };
}

function reveal(itemId: string): ExerciseDefinition {
  return {
    id: `${itemId}:flashcard`,
    itemId,
    collectionId: "collection",
    type: "flashcard",
    prompt: itemId,
    instructions: "Reveal the answer.",
    answer: { kind: "reveal", answers: ["yes"] },
  };
}

function state() {
  return createStudySession({
    id: "session-1",
    studySetId: "set-1",
    items: [
      { itemId: "a", exercise: typed("a") },
      { itemId: "b", exercise: reveal("b") },
    ],
    now: NOW,
  });
}

describe("study session management", () => {
  it("answers, advances, and summarizes a mixed exercise session", () => {
    const created = state();
    expect(currentSessionItem(created)?.itemId).toBe("a");

    const first = answerSession(
      created,
      { kind: "text", value: "はい" },
      japaneseLanguage,
      NOW + 1_000,
    );
    expect(first.result).toMatchObject({
      itemId: "a",
      exerciseType: "typed",
      correct: true,
    });

    const secondItem = advanceSession(first.state, NOW + 2_000);
    expect(currentSessionItem(secondItem)?.itemId).toBe("b");

    const second = answerSession(
      secondItem,
      { kind: "reveal", correct: false },
      japaneseLanguage,
      NOW + 3_000,
    );
    expect(second.result.correct).toBe(false);

    const finished = advanceSession(second.state, NOW + 4_000);
    expect(currentSessionItem(finished)).toBeUndefined();
    expect(summarizeSession(finished, NOW + 5_000)).toEqual({
      totalItems: 2,
      answered: 2,
      correct: 1,
      incorrect: 1,
      accuracy: 0.5,
      missedItemIds: ["b"],
      durationMs: 4_000,
      completed: true,
    });
  });

  it("pauses and resumes without accepting answers", () => {
    const paused = pauseSession(state());
    expect(currentSessionItem(paused)).toBeUndefined();
    expect(() =>
      answerSession(
        paused,
        { kind: "text", value: "はい" },
        japaneseLanguage,
        NOW + 1_000,
      ),
    ).toThrow(/paused/i);

    const resumed = resumeSession(paused);
    expect(currentSessionItem(resumed)?.itemId).toBe("a");
    expect(
      answerSession(
        resumed,
        { kind: "text", value: "はい" },
        japaneseLanguage,
        NOW + 2_000,
      ).result.correct,
    ).toBe(true);
  });

  it("retries only missed items in a fresh session", () => {
    const first = answerSession(
      state(),
      { kind: "text", value: "いいえ" },
      japaneseLanguage,
      NOW + 1_000,
    );
    const second = advanceSession(first.state, NOW + 2_000);
    const third = answerSession(
      second,
      { kind: "reveal", correct: true },
      japaneseLanguage,
      NOW + 3_000,
    );
    const finished = advanceSession(third.state, NOW + 4_000);

    const retry = retryMissedSession(finished, {
      id: "session-2",
      now: NOW + 5_000,
    });

    expect(retry).toMatchObject({
      id: "session-2",
      studySetId: "set-1",
      index: 0,
      results: [],
      paused: false,
      startedAt: NOW + 5_000,
    });
    expect(retry?.items.map((item) => item.itemId)).toEqual(["a"]);
    expect(summarizeSession(retry as NonNullable<typeof retry>)).toMatchObject({
      totalItems: 1,
      answered: 0,
      completed: false,
    });
  });

  it("rejects answers when the session is complete", () => {
    const first = answerSession(
      state(),
      { kind: "text", value: "はい" },
      japaneseLanguage,
      NOW + 1_000,
    );
    const second = advanceSession(first.state, NOW + 2_000);
    const third = answerSession(
      second,
      { kind: "reveal", correct: true },
      japaneseLanguage,
      NOW + 3_000,
    );
    const finished = advanceSession(third.state, NOW + 4_000);

    expect(() =>
      answerSession(
        finished,
        { kind: "text", value: "はい" },
        japaneseLanguage,
        NOW + 5_000,
      ),
    ).toThrow(/complete|current/i);
  });
});
