import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  BACKUP_STORE_NAMES,
  type BackupData,
  type BackupFile,
  createBackup,
  importBackup,
  MAX_BACKUP_BYTES,
  parseBackup,
  parseBackupText,
  serializeBackup,
} from "../../src/storage/backup";
import { createIndexedDbAdapter } from "../../src/storage/indexeddb";
import { createMemoryAdapter } from "../../src/storage/memory";
import {
  getOrCreateDeviceId,
  LEGACY_DEVICE_ID,
  LEGACY_SCHEDULING_ALGORITHM,
  LEGACY_SCHEDULING_VERSION,
  SYNC_STATE_ID,
} from "../../src/storage/sync";
import type {
  MediaAssetRecord,
  ProgressRecord,
  StorageAdapter,
  StoreRecordMap,
} from "../../src/storage/types";
import { DEFAULT_STUDY_SETTINGS } from "../../src/study/types";
import { recordFor } from "./fixtures";

let databaseCounter = 0;

function progressRecord(
  id: string,
  studySetId: string,
  itemId: string,
): ProgressRecord {
  return {
    id,
    studySetId,
    itemId,
    status: "correct",
    dueAt: "2026-01-01T00:00:00.000Z",
    intervalDays: 1,
    easeFactor: 2.5,
    repetitions: 1,
    lapses: 0,
    deferredNextSession: false,
    lastReviewedAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function backupWith(data: Partial<BackupData> = {}): BackupFile {
  const empty = Object.fromEntries(
    BACKUP_STORE_NAMES.map((store) => [store, []]),
  ) as unknown as BackupData;

  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: "0.1.0",
    exportedAt: "2026-01-01T00:00:00.000Z",
    data: { ...empty, ...data },
  };
}

async function seededAdapter(): Promise<StorageAdapter> {
  const adapter = createMemoryAdapter();
  await adapter.put("studySets", recordFor("studySets", "set"));
  await adapter.put("progress", recordFor("progress", "progress"));
  await adapter.put("reviewHistory", recordFor("reviewHistory", "review"));
  await adapter.put("settings", recordFor("settings", "setting"));
  await adapter.put("bookmarks", recordFor("bookmarks", "bookmark"));
  await adapter.put("notes", recordFor("notes", "note"));
  await adapter.put(
    "courseProgress",
    recordFor("courseProgress", "course-progress"),
  );
  await adapter.put("installedPacks", recordFor("installedPacks", "pack"));
  await adapter.put(
    "customCollections",
    recordFor("customCollections", "collection"),
  );
  await adapter.put("customItems", recordFor("customItems", "item"));
  await adapter.put("mediaAssets", recordFor("mediaAssets", "media"));
  return adapter;
}

describe("backup export", () => {
  it("keeps the backup schema version independent from the database version", () => {
    expect(BACKUP_SCHEMA_VERSION).toBe(1);
  });

  it("exports every personal-data store with a schema version", async () => {
    const adapter = await seededAdapter();
    const backup = await createBackup(adapter, {
      appVersion: "0.1.0",
      now: new Date("2026-02-03T04:05:06.000Z"),
    });

    expect(backup.format).toBe(BACKUP_FORMAT);
    expect(backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(backup.appVersion).toBe("0.1.0");
    expect(backup.exportedAt).toBe("2026-02-03T04:05:06.000Z");
    expect(Object.keys(backup.data).sort()).toEqual(
      [...BACKUP_STORE_NAMES].sort(),
    );
    expect(backup.data.studySets).toEqual([recordFor("studySets", "set")]);
    expect(backup.data.courseProgress).toEqual([
      recordFor("courseProgress", "course-progress"),
    ]);
    expect("mediaAssets" in backup.data).toBe(false);
  });

  it("serializes and parses a complete backup without loss", async () => {
    const adapter = await seededAdapter();
    const backup = await createBackup(adapter, { appVersion: "0.1.0" });
    const parsed = parseBackupText(serializeBackup(backup));

    expect(parsed).toEqual(backup);
  });

  it("requires an application version", async () => {
    const adapter = createMemoryAdapter();

    await expect(createBackup(adapter, { appVersion: "  " })).rejects.toThrow(
      /Application version is required/,
    );
  });

  it("accepts backups created before study settings were stored", () => {
    const legacy = backupWith({
      studySets: [
        {
          id: "legacy-set",
          name: "Legacy",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        } as unknown as StoreRecordMap["studySets"],
      ],
      progress: [
        {
          id: "legacy-progress",
          studySetId: "legacy-set",
          itemId: "item",
          status: "correct",
          dueAt: "2026-01-01T00:00:00.000Z",
          intervalDays: 1,
          easeFactor: 2.5,
          repetitions: 1,
          lapses: 0,
          lastReviewedAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        } as unknown as ProgressRecord,
      ],
    });

    const parsed = parseBackup(legacy);

    expect(parsed.data.studySets[0]).toMatchObject({
      id: "legacy-set",
      collectionIds: [],
      settings: { reviewMode: "srs", autoSubmission: true },
    });
    expect(parsed.data.progress[0]?.deferredNextSession).toBe(false);
  });

  it("accepts backups created before course progress was stored", () => {
    const legacy = backupWith();
    const data: Record<string, unknown> = { ...legacy.data };
    delete data.courseProgress;

    const parsed = parseBackup({ ...legacy, data });

    expect(parsed.data.courseProgress).toEqual([]);
  });

  it("round-trips synchronization and review-event metadata", async () => {
    const adapter = createMemoryAdapter();
    await adapter.put("studySets", {
      ...recordFor("studySets", "synced"),
      sync: {
        status: "synced",
        revision: 3,
        remoteRevision: "etag-7",
        lastSyncedAt: "2026-01-02T00:00:00.000Z",
      },
    });
    await adapter.put("reviewHistory", {
      ...recordFor("reviewHistory", "event"),
      deviceId: "device_alpha",
      schedulingAlgorithm: "truelingo-srs",
      schedulingVersion: 1,
      settings: DEFAULT_STUDY_SETTINGS,
    });
    await adapter.put("progress", {
      ...progressRecord("progress-1", "set-1", "item-1"),
      releasedAt: "2026-01-03T00:00:00.000Z",
    });

    const backup = await createBackup(adapter, { appVersion: "0.1.0" });
    const parsed = parseBackupText(serializeBackup(backup));

    expect(parsed).toEqual(backup);
    expect(parsed.data.studySets[0]?.sync).toEqual({
      status: "synced",
      revision: 3,
      remoteRevision: "etag-7",
      lastSyncedAt: "2026-01-02T00:00:00.000Z",
    });
    expect(parsed.data.reviewHistory[0]).toMatchObject({
      deviceId: "device_alpha",
      schedulingAlgorithm: "truelingo-srs",
      schedulingVersion: 1,
      settings: DEFAULT_STUDY_SETTINGS,
    });
    expect(parsed.data.progress[0]?.releasedAt).toBe(
      "2026-01-03T00:00:00.000Z",
    );
  });

  it("normalizes review events from backups created before synchronization metadata", () => {
    const legacy = backupWith({
      reviewHistory: [
        {
          id: "legacy-review",
          studySetId: "legacy-set",
          itemId: "legacy-item",
          reviewedAt: "2026-01-01T00:00:00.000Z",
          result: "correct",
        } as unknown as StoreRecordMap["reviewHistory"],
      ],
    });

    const parsed = parseBackup(legacy);

    expect(parsed.data.reviewHistory[0]).toMatchObject({
      deviceId: LEGACY_DEVICE_ID,
      schedulingAlgorithm: LEGACY_SCHEDULING_ALGORITHM,
      schedulingVersion: LEGACY_SCHEDULING_VERSION,
    });
  });

  it("refuses to serialize a backup that exceeds the import limit", () => {
    const backup = backupWith({
      settings: [
        {
          ...recordFor("settings", "oversized"),
          value: "x".repeat(MAX_BACKUP_BYTES),
        },
      ],
    });

    expect(() => serializeBackup(backup)).toThrow(/too large/i);
  });

  it("refuses to serialize values that JSON would silently change", () => {
    const backup = backupWith({
      settings: [
        {
          ...recordFor("settings", "invalid-json"),
          value: { missing: undefined },
        } as unknown as StoreRecordMap["settings"],
      ],
    });

    expect(() => serializeBackup(backup)).toThrow(/JSON-compatible/i);
  });
});

describe("backup validation", () => {
  const invalidCases: Array<{
    readonly name: string;
    readonly build: () => unknown;
    readonly error: RegExp;
  }> = [
    {
      name: "an unknown format",
      build: () => ({ ...backupWith(), format: "something-else" }),
      error: /Backup format/,
    },
    {
      name: "an unsupported schema version",
      build: () => ({ ...backupWith(), schemaVersion: 99 }),
      error: /Unsupported backup schema version/,
    },
    {
      name: "a missing application version",
      build: () => ({ ...backupWith(), appVersion: "" }),
      error: /appVersion/,
    },
    {
      name: "an invalid export date",
      build: () => ({ ...backupWith(), exportedAt: "not-a-date" }),
      error: /exportedAt/,
    },
    {
      name: "a missing store",
      build: () => {
        const backup = backupWith();
        return {
          ...backup,
          data: { ...backup.data, notes: undefined },
        };
      },
      error: /notes must be an array/,
    },
    {
      name: "an unknown store",
      build: () => {
        const backup = backupWith();
        return {
          ...backup,
          data: { ...backup.data, mystery: [] },
        };
      },
      error: /unsupported store "mystery"/,
    },
    {
      name: "duplicate record IDs",
      build: () =>
        backupWith({
          studySets: [
            recordFor("studySets", "duplicate"),
            recordFor("studySets", "duplicate", 2),
          ],
        }),
      error: /is duplicated/,
    },
    {
      name: "an invalid study set",
      build: () =>
        backupWith({
          studySets: [
            { id: "broken" } as unknown as StoreRecordMap["studySets"],
          ],
        }),
      error: /name/,
    },
    {
      name: "an invalid review result",
      build: () =>
        backupWith({
          reviewHistory: [
            {
              ...recordFor("reviewHistory", "review"),
              result: "maybe",
            } as unknown as StoreRecordMap["reviewHistory"],
          ],
        }),
      error: /result/,
    },
    {
      name: "a negative progress interval",
      build: () =>
        backupWith({
          progress: [
            {
              ...recordFor("progress", "progress"),
              intervalDays: -1,
            },
          ],
        }),
      error: /intervalDays/,
    },
    {
      name: "duplicate completed lessons",
      build: () =>
        backupWith({
          courseProgress: [
            {
              ...recordFor("courseProgress", "course-progress"),
              completedLessons: [
                {
                  lessonId: "lesson-1",
                  completedAt: "2026-01-01T00:00:00.000Z",
                },
                {
                  lessonId: "lesson-1",
                  completedAt: "2026-01-02T00:00:00.000Z",
                },
              ],
            },
          ],
        }),
      error: /lessonId "lesson-1" is duplicated/,
    },
    {
      name: "a non-finite setting value",
      build: () =>
        backupWith({
          settings: [
            {
              ...recordFor("settings", "setting"),
              value: Number.NaN,
            },
          ],
        }),
      error: /JSON-compatible/,
    },
    {
      name: "non-JSON custom item data",
      build: () =>
        backupWith({
          customItems: [
            {
              ...recordFor("customItems", "item"),
              data: { nested: [undefined] },
            } as unknown as StoreRecordMap["customItems"],
          ],
        }),
      error: /JSON-compatible/,
    },
  ];

  for (const invalidCase of invalidCases) {
    it(`rejects ${invalidCase.name}`, () => {
      expect(() => parseBackup(invalidCase.build())).toThrow(invalidCase.error);
    });
  }

  it("rejects malformed JSON", () => {
    expect(() => parseBackupText("{not json")).toThrow(/not valid JSON/);
  });

  it("rejects an oversized backup before parsing it", () => {
    expect(() => parseBackupText("x".repeat(MAX_BACKUP_BYTES + 1))).toThrow(
      /too large/,
    );
  });

  it("rejects an invalid backup before writing anything", async () => {
    const adapter = createMemoryAdapter();
    await adapter.put("studySets", recordFor("studySets", "local"));
    const invalid = backupWith({
      notes: [
        recordFor("notes", "duplicate"),
        recordFor("notes", "duplicate", 2),
      ],
    });

    await expect(
      importBackup(adapter, invalid, { mode: "replace", confirmReplace: true }),
    ).rejects.toThrow(/is duplicated/);

    expect(await adapter.getAll("studySets")).toEqual([
      recordFor("studySets", "local"),
    ]);
    expect(await adapter.count("notes")).toBe(0);
  });
});

describe("backup restoration", () => {
  it("merges new records and keeps existing IDs", async () => {
    const adapter = createMemoryAdapter();
    await adapter.put("studySets", {
      ...recordFor("studySets", "keep"),
      name: "Local name",
    });
    const backup = backupWith({
      studySets: [
        { ...recordFor("studySets", "keep", 2), name: "Remote name" },
        recordFor("studySets", "remote"),
      ],
      notes: [recordFor("notes", "remote-note")],
    });

    const summary = await importBackup(adapter, backup, { mode: "merge" });

    expect(summary).toMatchObject({
      mode: "merge",
      imported: 2,
      skipped: 1,
      total: 3,
    });
    expect(summary.stores.studySets).toEqual({ imported: 1, skipped: 1 });
    expect(summary.stores.notes).toEqual({ imported: 1, skipped: 0 });

    const studySets = await adapter.getAll("studySets");
    expect(studySets).toHaveLength(2);
    expect(studySets.find((set) => set.id === "keep")?.name).toBe("Local name");
    expect(studySets.find((set) => set.id === "remote")?.name).toBe(
      "Study set remote",
    );
  });

  it("restores an exported backup into a new database", async () => {
    const source = await seededAdapter();
    const backup = await createBackup(source, { appVersion: "0.1.0" });
    const target = createMemoryAdapter();

    const summary = await importBackup(target, backup, {
      mode: "replace",
      confirmReplace: true,
    });

    expect(summary.imported).toBe(10);
    expect(summary.skipped).toBe(0);
    expect(await target.getAll("studySets")).toEqual(
      await source.getAll("studySets"),
    );
    expect(await target.getAll("customItems")).toEqual(
      await source.getAll("customItems"),
    );
    expect(await target.getAll("courseProgress")).toEqual(
      await source.getAll("courseProgress"),
    );
  });

  it.each(["merge", "replace"] as const)(
    "stages restored synced records as pending in %s mode",
    async (mode) => {
      const adapter = createMemoryAdapter();
      const backup = backupWith({
        studySets: [
          {
            ...recordFor("studySets", "restored"),
            sync: {
              status: "synced",
              revision: 3,
              remoteRevision: "etag-7",
              lastSyncedAt: "2026-01-02T00:00:00.000Z",
            },
          },
        ],
      });

      await importBackup(
        adapter,
        backup,
        mode === "replace"
          ? { mode: "replace", confirmReplace: true }
          : { mode: "merge" },
      );

      expect(await adapter.get("studySets", "restored")).toMatchObject({
        sync: { status: "pending", revision: 4 },
      });
    },
  );

  it("merges progress by study set and item even when IDs differ", async () => {
    databaseCounter += 1;
    const adapter = createIndexedDbAdapter({
      factory: new IDBFactory(),
      databaseName: `truelingo-backup-merge-${databaseCounter}`,
    });
    await adapter.initialize();
    await adapter.put("progress", progressRecord("local", "set", "item"));

    try {
      const summary = await importBackup(
        adapter,
        backupWith({
          progress: [progressRecord("remote", "set", "item")],
        }),
        { mode: "merge" },
      );

      expect(summary.imported).toBe(0);
      expect(summary.skipped).toBe(1);
      expect(summary.stores.progress).toEqual({ imported: 0, skipped: 1 });
      expect(await adapter.getAll("progress")).toEqual([
        progressRecord("local", "set", "item"),
      ]);
    } finally {
      adapter.close();
    }
  });

  it("rejects duplicate progress study set and item pairs in a backup", () => {
    const backup = backupWith({
      progress: [
        progressRecord("first", "set", "item"),
        progressRecord("second", "set", "item"),
      ],
    });

    expect(() => parseBackup(backup)).toThrow(/same study set and item/i);
  });

  it("requires explicit confirmation before replacing data", async () => {
    const adapter = createMemoryAdapter();
    await adapter.put("studySets", recordFor("studySets", "local"));

    await expect(
      importBackup(adapter, backupWith(), { mode: "replace" }),
    ).rejects.toThrow(/explicit confirmation/);
    expect(await adapter.count("studySets")).toBe(1);
  });

  it("replaces personal data but preserves media assets", async () => {
    const adapter = await seededAdapter();
    const media = recordFor("mediaAssets", "media");

    const summary = await importBackup(
      adapter,
      backupWith({
        studySets: [recordFor("studySets", "restored")],
      }),
      { mode: "replace", confirmReplace: true },
    );

    expect(summary.mode).toBe("replace");
    expect(await adapter.getAll("studySets")).toEqual([
      recordFor("studySets", "restored"),
    ]);
    expect(await adapter.count("notes")).toBe(0);
    const mediaAssets = await adapter.getAll("mediaAssets");
    expect(mediaAssets).toHaveLength(1);
    const storedMedia = mediaAssets[0] as MediaAssetRecord | undefined;
    expect(storedMedia?.id).toBe(media.id);
    expect(storedMedia?.mimeType).toBe(media.mimeType);
    expect(await storedMedia?.blob.text()).toBe(await media.blob.text());
  });

  it("keeps this install's device identity when a backup is restored", async () => {
    const adapter = createMemoryAdapter();
    const deviceId = await getOrCreateDeviceId(adapter);

    await importBackup(adapter, backupWith(), {
      mode: "replace",
      confirmReplace: true,
    });

    expect(await getOrCreateDeviceId(adapter)).toBe(deviceId);
    expect(await adapter.count("syncState")).toBe(1);
    expect((await adapter.get("syncState", SYNC_STATE_ID))?.deviceId).toBe(
      deviceId,
    );
  });
});
