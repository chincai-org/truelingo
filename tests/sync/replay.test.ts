import { describe, expect, it } from "vitest";
import type {
  ReviewHistoryRecord,
  StudySetRecord,
} from "../../src/storage/types";
import { progressRecordId } from "../../src/study/progress";
import { scheduleReview } from "../../src/study/scheduling";
import { DEFAULT_STUDY_SETTINGS } from "../../src/study/types";
import {
  replayProgress,
  replayProgressAfterResets,
} from "../../src/sync/replay";

const RESET_AT = "2026-01-02T00:00:00.000Z";
const FIRST = "2026-01-03T00:00:00.000Z";
const SECOND = "2026-01-04T00:00:00.000Z";

function studySet(id = "set-1"): StudySetRecord {
  return {
    id,
    name: `Set ${id}`,
    collectionIds: ["collection-1"],
    settings: DEFAULT_STUDY_SETTINGS,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function event(
  id: string,
  reviewedAt: string,
  result: "correct" | "incorrect" = "correct",
  studySetId = "set-1",
): ReviewHistoryRecord {
  return {
    id,
    studySetId,
    itemId: "item-1",
    reviewedAt,
    result,
    deviceId: "device-a",
    schedulingAlgorithm: "truelingo-srs",
    schedulingVersion: 1,
  };
}

describe("progress replay after a reset", () => {
  it("returns nothing when there is no reset", () => {
    expect(
      replayProgressAfterResets({
        resets: new Map(),
        events: [event("event-1", FIRST)],
        studySets: [studySet()],
      }),
    ).toEqual([]);
  });

  it("ignores events at or before the reset", () => {
    const records = replayProgressAfterResets({
      resets: new Map([["set-1", RESET_AT]]),
      events: [
        event("before", "2026-01-01T00:00:00.000Z"),
        event("at-reset", RESET_AT),
        event("after", FIRST),
      ],
      studySets: [studySet()],
    });

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      id: progressRecordId("set-1", "item-1"),
      lastReviewedAt: FIRST,
      repetitions: 1,
      status: "correct",
    });
  });

  it("replays the same scheduling sequence as live reviews", () => {
    const first = scheduleReview(
      undefined,
      true,
      DEFAULT_STUDY_SETTINGS,
      Date.parse(FIRST),
    );
    const second = scheduleReview(
      first,
      false,
      DEFAULT_STUDY_SETTINGS,
      Date.parse(SECOND),
    );

    const records = replayProgressAfterResets({
      resets: new Map([["set-1", RESET_AT]]),
      events: [event("second", SECOND, "incorrect"), event("first", FIRST)],
      studySets: [studySet()],
    });

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      status: second.status,
      dueAt: second.dueAt,
      intervalDays: second.intervalDays,
      easeFactor: second.easeFactor,
      repetitions: second.repetitions,
      lapses: second.lapses,
      deferredNextSession: second.deferredNextSession,
      lastReviewedAt: SECOND,
      updatedAt: SECOND,
    });
  });

  it("skips deleted study sets and invalid timestamps", () => {
    const records = replayProgressAfterResets({
      resets: new Map([["set-1", RESET_AT]]),
      events: [
        event("invalid", "not-a-date"),
        event("missing-set", FIRST, "correct", "set-2"),
      ],
      studySets: [studySet()],
    });

    expect(records).toEqual([]);
  });

  it("replays all recorded items when every event carries settings", () => {
    const settings = {
      ...DEFAULT_STUDY_SETTINGS,
      reviewMode: "simple" as const,
      correctBehavior: "next_day" as const,
    };
    const records = replayProgress({
      resets: new Map(),
      mode: "all",
      events: [
        { ...event("first", FIRST), settings },
        { ...event("second", SECOND, "incorrect"), settings },
      ],
      studySets: [studySet()],
    });

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      status: "incorrect",
      lastReviewedAt: SECOND,
      updatedAt: SECOND,
    });
  });

  it("leaves legacy events without settings to record-level merging", () => {
    const records = replayProgress({
      resets: new Map(),
      mode: "all",
      events: [event("legacy", FIRST)],
      studySets: [studySet()],
    });

    expect(records).toEqual([]);
  });

  it("reapplies a session release newer than the last review", () => {
    const settings = {
      ...DEFAULT_STUDY_SETTINGS,
      reviewMode: "simple" as const,
      correctBehavior: "next_session" as const,
    };
    const releasedAt = "2026-01-05T00:00:00.000Z";
    const records = replayProgress({
      resets: new Map(),
      mode: "all",
      events: [{ ...event("first", FIRST), settings }],
      releases: new Map([["set-1\u0000item-1", releasedAt]]),
      studySets: [studySet()],
    });

    expect(records[0]).toMatchObject({
      deferredNextSession: false,
      dueAt: releasedAt,
      updatedAt: releasedAt,
      releasedAt,
    });
  });

  it("ignores a session release older than the last review", () => {
    const settings = {
      ...DEFAULT_STUDY_SETTINGS,
      reviewMode: "simple" as const,
      correctBehavior: "next_session" as const,
    };
    const records = replayProgress({
      resets: new Map(),
      mode: "all",
      events: [{ ...event("first", SECOND), settings }],
      releases: new Map([["set-1\u0000item-1", FIRST]]),
      studySets: [studySet()],
    });

    expect(records[0]).toMatchObject({
      deferredNextSession: true,
      dueAt: null,
      releasedAt: FIRST,
    });
  });
});
