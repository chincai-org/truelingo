import { describe, expect, it } from "vitest";
import type {
  NoteRecord,
  ReviewHistoryRecord,
  SettingRecord,
  StudySetRecord,
} from "../../src/storage/types";
import { DEFAULT_STUDY_SETTINGS } from "../../src/study/types";
import {
  createSyncDocument,
  parseSyncDocument,
  SYNC_DOCUMENT_VERSION,
  SyncDocumentError,
} from "../../src/sync/document";
import { detectRecordConflicts, mergeReviewEvents } from "../../src/sync/merge";

const NOW = "2026-01-01T00:00:00.000Z";

function reviewEvent(
  id: string,
  overrides: Partial<ReviewHistoryRecord> = {},
): ReviewHistoryRecord {
  return {
    id,
    studySetId: "set-1",
    itemId: "item-1",
    reviewedAt: NOW,
    result: "correct",
    deviceId: "device-a",
    schedulingAlgorithm: "truelingo-srs",
    schedulingVersion: 1,
    ...overrides,
  };
}

function studySet(
  id: string,
  overrides: Partial<StudySetRecord> = {},
): StudySetRecord {
  return {
    id,
    name: `Set ${id}`,
    collectionIds: ["collection-1"],
    settings: DEFAULT_STUDY_SETTINGS,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe("review event merge", () => {
  it("unions events from both devices and keeps every concurrent review", () => {
    const local = [
      reviewEvent("event-1"),
      reviewEvent("event-2", { deviceId: "device-a" }),
    ];
    const remote = [
      reviewEvent("event-3", { deviceId: "device-b", itemId: "item-2" }),
      reviewEvent("event-2", { deviceId: "device-a" }),
    ];

    const merged = mergeReviewEvents(local, remote);

    expect(merged.map((event) => event.id)).toEqual([
      "event-1",
      "event-2",
      "event-3",
    ]);
    expect(merged[2]?.deviceId).toBe("device-b");
  });

  it("is idempotent when the same remote document is applied repeatedly", () => {
    const local = [reviewEvent("event-1")];
    const remote = [reviewEvent("event-1"), reviewEvent("event-2")];

    const once = mergeReviewEvents(local, remote);
    const twice = mergeReviewEvents(once, remote);

    expect(twice).toEqual(once);
  });

  it("orders events deterministically by timestamp and ID", () => {
    const events = [
      reviewEvent("event-c", { reviewedAt: "2026-01-01T00:00:00.000Z" }),
      reviewEvent("event-a", { reviewedAt: "2026-01-02T00:00:00.000Z" }),
      reviewEvent("event-b", { reviewedAt: "2026-01-01T00:00:00.000Z" }),
    ];

    const forward = mergeReviewEvents(events, []);
    const backward = mergeReviewEvents([...events].reverse(), []);

    expect(forward.map((event) => event.id)).toEqual([
      "event-b",
      "event-c",
      "event-a",
    ]);
    expect(backward).toEqual(forward);
  });

  it("rejects one event ID with two different payloads", () => {
    const local = [reviewEvent("event-1", { result: "correct" })];
    const remote = [reviewEvent("event-1", { result: "incorrect" })];

    expect(() => mergeReviewEvents(local, remote)).toThrow(/different/i);
  });
});

describe("conflict detection", () => {
  it("reports records that changed on both devices", () => {
    const local = studySet("set-1", {
      updatedAt: "2026-01-02T00:00:00.000Z",
      sync: { status: "pending", revision: 2 },
    });
    const remote = studySet("set-1", {
      updatedAt: "2026-01-03T00:00:00.000Z",
      sync: { status: "synced", revision: 3 },
    });

    expect(detectRecordConflicts([local], [remote])).toEqual([
      { id: "set-1", local, remote },
    ]);
  });

  it("ignores identical records and records that exist on one side only", () => {
    const shared = studySet("set-1", {
      sync: { status: "synced", revision: 1 },
    });
    const localOnly = studySet("set-2");

    expect(detectRecordConflicts([shared, localOnly], [{ ...shared }])).toEqual(
      [],
    );
  });

  it("treats differing content with equal timestamps as a conflict", () => {
    const local = studySet("set-1", { name: "Local name" });
    const remote = studySet("set-1", { name: "Remote name" });

    expect(detectRecordConflicts([local], [remote])).toHaveLength(1);
  });

  it("covers notes and settings, which also merge per record", () => {
    const localNote: NoteRecord = {
      id: "note-1",
      itemId: "item-1",
      text: "local",
      createdAt: NOW,
      updatedAt: "2026-01-02T00:00:00.000Z",
    };
    const remoteNote: NoteRecord = {
      ...localNote,
      text: "remote",
      updatedAt: "2026-01-03T00:00:00.000Z",
    };
    const localSetting: SettingRecord = {
      id: "theme",
      value: "dark",
      updatedAt: "2026-01-02T00:00:00.000Z",
    };
    const remoteSetting: SettingRecord = {
      ...localSetting,
      value: "light",
      updatedAt: "2026-01-03T00:00:00.000Z",
    };

    expect(detectRecordConflicts([localNote], [remoteNote])).toHaveLength(1);
    expect(detectRecordConflicts([localSetting], [remoteSetting])).toHaveLength(
      1,
    );
  });
});

describe("synchronization document", () => {
  const data = {
    studySets: [],
    progress: [],
    reviewHistory: [],
    settings: [],
    bookmarks: [],
    notes: [],
    courseProgress: [],
  };

  it("stamps a version, device, and timestamp", () => {
    const document = createSyncDocument(data, {
      deviceId: "device-a",
      now: () => new Date(NOW),
    });

    expect(document).toMatchObject({
      version: SYNC_DOCUMENT_VERSION,
      deviceId: "device-a",
      generatedAt: NOW,
      data,
    });
  });

  it("round-trips a valid document", () => {
    const document = createSyncDocument(data, {
      deviceId: "device-a",
      now: () => new Date(NOW),
    });

    expect(parseSyncDocument(JSON.parse(JSON.stringify(document)))).toEqual(
      document,
    );
  });

  it("rejects an unsupported document version", () => {
    const document = createSyncDocument(data, { deviceId: "device-a" });

    expect(() =>
      parseSyncDocument({ ...document, version: SYNC_DOCUMENT_VERSION + 1 }),
    ).toThrow(SyncDocumentError);
  });

  it("accepts a version 1 document without deletions", () => {
    const parsed = parseSyncDocument({
      version: 1,
      deviceId: "device-a",
      generatedAt: NOW,
      data,
    });

    expect(parsed.version).toBe(1);
    expect(parsed.data.deletions).toBeUndefined();
  });

  it("validates deletion entries", () => {
    expect(() =>
      parseSyncDocument({
        version: SYNC_DOCUMENT_VERSION,
        deviceId: "device-a",
        generatedAt: NOW,
        data: {
          ...data,
          deletions: [{ id: "delete-1" }],
        },
      }),
    ).toThrow(/deletions\[0\]/i);
  });

  it("rejects a document without synchronization data", () => {
    expect(() =>
      parseSyncDocument({
        version: SYNC_DOCUMENT_VERSION,
        deviceId: "device-a",
        generatedAt: NOW,
      }),
    ).toThrow(/data/i);
  });
});
