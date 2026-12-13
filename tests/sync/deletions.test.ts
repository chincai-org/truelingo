import { describe, expect, it } from "vitest";
import type {
  ProgressRecord,
  ReviewHistoryRecord,
  StudySetRecord,
  SyncDeletionRecord,
} from "../../src/storage/types";
import { DEFAULT_STUDY_SETTINGS } from "../../src/study/types";
import {
  applySyncDeletions,
  mergeSyncDeletions,
  type SyncCollections,
} from "../../src/sync/deletions";

const NOW = "2026-01-01T00:00:00.000Z";

function studySet(id: string, updatedAt = NOW): StudySetRecord {
  return {
    id,
    name: `Set ${id}`,
    collectionIds: ["collection-1"],
    settings: DEFAULT_STUDY_SETTINGS,
    createdAt: NOW,
    updatedAt,
  };
}

function progress(
  studySetId: string,
  itemId: string,
  updatedAt = NOW,
): ProgressRecord {
  return {
    id: `progress:${studySetId}:${itemId}`,
    studySetId,
    itemId,
    status: "correct",
    dueAt: null,
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 1,
    lapses: 0,
    deferredNextSession: false,
    lastReviewedAt: updatedAt,
    updatedAt,
  };
}

function event(
  id: string,
  studySetId: string,
  reviewedAt = NOW,
): ReviewHistoryRecord {
  return {
    id,
    studySetId,
    itemId: "item-1",
    reviewedAt,
    result: "correct",
    deviceId: "device-a",
    schedulingAlgorithm: "truelingo-srs",
    schedulingVersion: 1,
  };
}

function deletion(
  overrides: Partial<SyncDeletionRecord> & Pick<SyncDeletionRecord, "id">,
): SyncDeletionRecord {
  return {
    kind: "record",
    store: "studySets",
    targetId: "set-1",
    deletedAt: NOW,
    deviceId: "device-a",
    ...overrides,
  };
}

function collections(
  overrides: Partial<SyncCollections> = {},
): SyncCollections {
  return {
    studySets: [],
    progress: [],
    reviewHistory: [],
    settings: [],
    bookmarks: [],
    notes: [],
    courseProgress: [],
    ...overrides,
  };
}

describe("synchronization deletions", () => {
  it("keeps the latest tombstone for the same target", () => {
    const older = deletion({ id: "record:studySets:set-1" });
    const newer = deletion({
      id: "record:studySets:set-1",
      deletedAt: "2026-01-02T00:00:00.000Z",
    });

    expect(mergeSyncDeletions([newer], [older])).toEqual([newer]);
    expect(mergeSyncDeletions([older], [newer])).toEqual([newer]);
  });

  it("removes a deleted study set, its progress, and its review history", () => {
    const local = collections({
      studySets: [studySet("set-1")],
      progress: [progress("set-1", "item-1")],
      reviewHistory: [event("event-1", "set-1")],
    });
    const remote = collections({
      studySets: [studySet("set-1"), studySet("set-2")],
      progress: [progress("set-1", "item-1"), progress("set-2", "item-2")],
      reviewHistory: [event("event-1", "set-1"), event("event-2", "set-2")],
    });

    const result = applySyncDeletions(local, remote, [
      deletion({ id: "record:studySets:set-1" }),
    ]);

    expect(result.local.studySets.map((record) => record.id)).toEqual([]);
    expect(result.remote.studySets.map((record) => record.id)).toEqual([
      "set-2",
    ]);
    expect(result.local.progress).toEqual([]);
    expect(result.remote.progress.map((record) => record.id)).toEqual([
      "progress:set-2:item-2",
    ]);
    expect(result.local.reviewHistory).toEqual([]);
    expect(result.remote.reviewHistory.map((record) => record.id)).toEqual([
      "event-2",
    ]);
    expect(result.removedLocal).toEqual([
      { store: "studySets", id: "set-1" },
      { store: "progress", id: "progress:set-1:item-1" },
      { store: "reviewHistory", id: "event-1" },
    ]);
  });

  it("removes progress written before a reset but keeps later reviews", () => {
    const local = collections({
      progress: [
        progress("set-1", "item-1", "2026-01-01T00:00:00.000Z"),
        progress("set-1", "item-2", "2026-01-03T00:00:00.000Z"),
      ],
      reviewHistory: [event("event-1", "set-1")],
    });

    const result = applySyncDeletions(local, collections(), [
      deletion({
        id: "reset:progress:set-1",
        kind: "reset",
        store: "progress",
        deletedAt: "2026-01-02T00:00:00.000Z",
      }),
    ]);

    expect(result.local.progress.map((record) => record.itemId)).toEqual([
      "item-2",
    ]);
    expect(result.local.reviewHistory).toHaveLength(1);
    expect(result.resets.get("set-1")).toBe("2026-01-02T00:00:00.000Z");
  });

  it("does not delete a record recreated after the tombstone", () => {
    const local = collections({
      studySets: [studySet("set-1", "2026-01-03T00:00:00.000Z")],
    });

    const result = applySyncDeletions(local, collections(), [
      deletion({
        id: "record:studySets:set-1",
        deletedAt: "2026-01-02T00:00:00.000Z",
      }),
    ]);

    expect(result.local.studySets).toHaveLength(1);
    expect(result.removedLocal).toEqual([]);
  });

  it("drops resets for study sets that are themselves deleted", () => {
    const local = collections({
      studySets: [studySet("set-1")],
      progress: [progress("set-1", "item-1")],
    });

    const result = applySyncDeletions(local, collections(), [
      deletion({ id: "record:studySets:set-1" }),
      deletion({
        id: "reset:progress:set-1",
        kind: "reset",
        store: "progress",
      }),
    ]);

    expect(result.resets.size).toBe(0);
    expect(result.local.progress).toEqual([]);
  });
});
