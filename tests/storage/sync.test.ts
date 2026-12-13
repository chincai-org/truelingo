import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import {
  type ContentRegistry,
  createContentRegistry,
} from "../../src/content/registry";
import type {
  ContentCollection,
  VocabularyLearningItem,
} from "../../src/content/types";
import { createIndexedDbAdapter } from "../../src/storage/indexeddb";
import { createMemoryAdapter } from "../../src/storage/memory";
import { STORE_DEFINITIONS } from "../../src/storage/schema";
import {
  DEFAULT_SYNC_PREFERENCES,
  getOrCreateDeviceId,
  getSyncConflicts,
  getSyncDeletions,
  getSyncPreferences,
  LEGACY_DEVICE_ID,
  LEGACY_SCHEDULING_ALGORITHM,
  LEGACY_SCHEDULING_VERSION,
  pendingSyncMetadata,
  pruneSyncDeletions,
  recordSyncDeletion,
  SCHEDULING_ALGORITHM_VERSION,
  SIMPLE_SCHEDULING_ALGORITHM,
  SRS_SCHEDULING_ALGORITHM,
  SYNC_DELETION_RETENTION_MS,
  SYNC_STATE_ID,
  setSyncPreferences,
} from "../../src/storage/sync";
import { createStudyService } from "../../src/study/service";
import { DEFAULT_STUDY_SETTINGS } from "../../src/study/types";
import { recordFor } from "./fixtures";

const NOW = Date.parse("2026-01-01T00:00:00.000Z");
let databaseCounter = 0;

function nextDatabaseName(prefix: string): string {
  databaseCounter += 1;
  return `truelingo-${prefix}-${databaseCounter}`;
}

function vocabularyItem(id: string): VocabularyLearningItem {
  return {
    id,
    languageId: "ja",
    type: "vocabulary",
    collectionId: "test-collection",
    tags: [],
    data: {
      word: `word-${id}`,
      reading: `reading-${id}`,
      meanings: [`meaning-${id}`],
    },
  };
}

function content(): ContentRegistry {
  const registry = createContentRegistry();
  const collection: ContentCollection<VocabularyLearningItem> = {
    id: "test-collection",
    languageId: "ja",
    category: "vocabulary",
    name: "Test collection",
    source: "builtin",
    version: "1.0.0",
    items: [vocabularyItem("item-1")],
  };
  registry.register(collection);
  return registry;
}

/**
 * Creates a database at the previous schema version with user data already in
 * place. Replaying the current adapter over it exercises the real upgrade
 * transaction instead of a mocked migration.
 */
async function seedVersion2Database(
  factory: IDBFactory,
  databaseName: string,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const request = factory.open(databaseName, 2);

    request.onupgradeneeded = () => {
      const database = request.result;
      for (const definition of STORE_DEFINITIONS) {
        if (definition.name === "syncState") {
          continue;
        }
        const store = database.createObjectStore(definition.name, {
          keyPath: definition.keyPath,
        });
        for (const index of definition.indexes) {
          store.createIndex(index.name, index.keyPath, {
            unique: index.unique ?? false,
          });
        }
      }

      const transaction = request.transaction;
      if (transaction === null) {
        throw new Error("The version-change transaction is missing.");
      }
      transaction.objectStore("studySets").put(recordFor("studySets", "set"));
      transaction
        .objectStore("progress")
        .put(recordFor("progress", "progress"));
      transaction
        .objectStore("reviewHistory")
        .put(recordFor("reviewHistory", "review"));
    };

    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
    request.onerror = () => {
      reject(request.error);
    };
  });
}

describe("device identity", () => {
  it("returns one stable device ID per install", async () => {
    const factory = new IDBFactory();
    const databaseName = nextDatabaseName("device");
    const first = createIndexedDbAdapter({ factory, databaseName });
    await first.initialize();

    const deviceId = await getOrCreateDeviceId(first);
    expect(deviceId).toMatch(/^device_/);
    expect(await getOrCreateDeviceId(first)).toBe(deviceId);
    first.close();

    const reopened = createIndexedDbAdapter({ factory, databaseName });
    await reopened.initialize();
    expect(await getOrCreateDeviceId(reopened)).toBe(deviceId);
    reopened.close();
  });

  it("keeps separate installs independent", async () => {
    const factory = new IDBFactory();
    const first = createIndexedDbAdapter({
      factory,
      databaseName: nextDatabaseName("device-a"),
    });
    const second = createIndexedDbAdapter({
      factory,
      databaseName: nextDatabaseName("device-b"),
    });
    await first.initialize();
    await second.initialize();

    const firstId = await getOrCreateDeviceId(first);
    const secondId = await getOrCreateDeviceId(second);

    expect(firstId).not.toBe(secondId);
    first.close();
    second.close();
  });
});

describe("persisted sync conflicts", () => {
  it("defaults to empty and reads conflicts stored on the install record", async () => {
    const storage = createMemoryAdapter();
    expect(await getSyncConflicts(storage)).toEqual([]);

    const timestamp = new Date(NOW).toISOString();
    await storage.put("syncState", {
      id: SYNC_STATE_ID,
      deviceId: "device_test",
      conflicts: [
        {
          store: "studySets",
          id: "set",
          local: recordFor("studySets", "local"),
          remote: recordFor("studySets", "remote"),
          detectedAt: timestamp,
        },
      ],
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    expect(await getSyncConflicts(storage)).toHaveLength(1);
  });
});

describe("pending sync metadata", () => {
  it("increments the local revision and keeps the remote base revision", () => {
    expect(
      pendingSyncMetadata({
        status: "synced",
        revision: 4,
        remoteRevision: "etag-3",
        lastSyncedAt: "2026-01-02T00:00:00.000Z",
      }),
    ).toEqual({
      status: "pending",
      revision: 5,
      remoteRevision: "etag-3",
      lastSyncedAt: "2026-01-02T00:00:00.000Z",
    });
  });

  it("preserves conflict resolution intent when a record is edited", () => {
    expect(
      pendingSyncMetadata({ status: "pending", revision: 2, force: true }),
    ).toMatchObject({ status: "pending", revision: 3, force: true });
  });
});

describe("synchronization metadata migration", () => {
  it("preserves version 2 user data and marks mutable records pending", async () => {
    const factory = new IDBFactory();
    const databaseName = nextDatabaseName("migration");
    await seedVersion2Database(factory, databaseName);

    const adapter = createIndexedDbAdapter({ factory, databaseName });
    await adapter.initialize();

    try {
      const studySet = await adapter.get("studySets", "set");
      expect(studySet).toMatchObject(recordFor("studySets", "set"));
      expect(studySet?.sync).toEqual({ status: "pending", revision: 0 });

      const progress = await adapter.get("progress", "progress");
      expect(progress).toMatchObject(recordFor("progress", "progress"));
      expect(progress?.sync).toEqual({ status: "pending", revision: 0 });

      const review = await adapter.get("reviewHistory", "review");
      expect(review).toMatchObject(recordFor("reviewHistory", "review"));
      expect(review).toMatchObject({
        deviceId: LEGACY_DEVICE_ID,
        schedulingAlgorithm: LEGACY_SCHEDULING_ALGORITHM,
        schedulingVersion: LEGACY_SCHEDULING_VERSION,
      });

      expect(await adapter.count("syncState")).toBe(0);
      expect(await getOrCreateDeviceId(adapter)).toMatch(/^device_/);
      expect(await adapter.count("syncState")).toBe(1);
    } finally {
      adapter.close();
    }
  });
});

describe("tombstone retention", () => {
  function deletion(id: string, deletedAt: string) {
    return {
      id,
      kind: "record" as const,
      store: "studySets" as const,
      targetId: id,
      deletedAt,
      deviceId: "device-1",
    };
  }

  it("drops tombstones older than the retention window", () => {
    const cutoff = new Date(NOW - SYNC_DELETION_RETENTION_MS).toISOString();
    const kept = [
      deletion("recent", new Date(NOW - 1_000).toISOString()),
      deletion("boundary", cutoff),
    ];
    const deleted = deletion(
      "ancient",
      new Date(NOW - SYNC_DELETION_RETENTION_MS - 1).toISOString(),
    );

    expect(
      pruneSyncDeletions([deleted, ...kept], new Date(NOW).toISOString()),
    ).toEqual(kept);
  });

  it("keeps a tombstone with an unparsable timestamp", () => {
    const invalid = deletion("invalid", "not-a-date");

    expect(pruneSyncDeletions([invalid], new Date(NOW).toISOString())).toEqual([
      invalid,
    ]);
  });

  it("returns the input unchanged when the clock is invalid", () => {
    const entries = [deletion("recent", new Date(NOW).toISOString())];

    expect(pruneSyncDeletions(entries, "not-a-date")).toBe(entries);
  });
});

describe("synchronization preferences", () => {
  it("defaults to an enabled manual panel with automatic runs off", async () => {
    const storage = createMemoryAdapter();

    expect(await getSyncPreferences(storage)).toEqual(DEFAULT_SYNC_PREFERENCES);
  });

  it("persists a per-install disable without touching other install data", async () => {
    const storage = createMemoryAdapter();
    await storage.put("syncState", {
      id: SYNC_STATE_ID,
      deviceId: "device-1",
      lastRemoteRevision: "etag-1",
      lastSyncedAt: "2026-01-01T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const next = await setSyncPreferences(
      storage,
      { enabled: false, auto: true },
      { now: () => new Date(NOW) },
    );

    expect(next).toEqual({ enabled: false, auto: true });
    expect(await getSyncPreferences(storage)).toEqual({
      enabled: false,
      auto: true,
    });
    expect(await storage.get("syncState", SYNC_STATE_ID)).toMatchObject({
      deviceId: "device-1",
      lastRemoteRevision: "etag-1",
      lastSyncedAt: "2026-01-01T00:00:00.000Z",
      preferences: { enabled: false, auto: true },
    });
  });

  it("creates the install record when no synchronization has run", async () => {
    const storage = createMemoryAdapter();

    await setSyncPreferences(storage, { auto: true });

    expect(await storage.get("syncState", SYNC_STATE_ID)).toMatchObject({
      preferences: { enabled: true, auto: true },
    });
    expect(await getOrCreateDeviceId(storage)).toMatch(/^device_/);
  });

  it("keeps preferences and tombstones when device identity is created", async () => {
    const storage = createMemoryAdapter();
    await storage.put("syncState", {
      id: SYNC_STATE_ID,
      deviceId: "",
      preferences: { enabled: false, auto: true },
      deletions: [
        {
          id: "record:studySets:set-1",
          kind: "record",
          store: "studySets",
          targetId: "set-1",
          deletedAt: "2026-01-01T00:00:00.000Z",
          deviceId: "device-old",
        },
      ],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const deviceId = await getOrCreateDeviceId(storage);

    expect(await storage.get("syncState", SYNC_STATE_ID)).toMatchObject({
      deviceId,
      preferences: { enabled: false, auto: true },
      deletions: [expect.objectContaining({ targetId: "set-1" })],
    });
  });
});

describe("propagated deletions", () => {
  it("defaults to empty and records one tombstone per target", async () => {
    const storage = createMemoryAdapter();
    expect(await getSyncDeletions(storage)).toEqual([]);

    const deletion = await recordSyncDeletion(
      storage,
      { kind: "record", store: "studySets", targetId: "set-1" },
      { now: () => new Date(NOW) },
    );

    expect(deletion).toMatchObject({
      id: "record:studySets:set-1",
      kind: "record",
      store: "studySets",
      targetId: "set-1",
      deletedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(await getSyncDeletions(storage)).toEqual([deletion]);
  });

  it("replaces an older tombstone for the same target", async () => {
    const storage = createMemoryAdapter();
    await recordSyncDeletion(
      storage,
      { kind: "record", store: "notes", targetId: "note-1" },
      { now: () => new Date("2026-01-01T00:00:00.000Z") },
    );
    await recordSyncDeletion(
      storage,
      { kind: "record", store: "notes", targetId: "note-1" },
      { now: () => new Date("2026-01-02T00:00:00.000Z") },
    );

    expect(await getSyncDeletions(storage)).toEqual([
      expect.objectContaining({
        id: "record:notes:note-1",
        deletedAt: "2026-01-02T00:00:00.000Z",
      }),
    ]);
  });

  it("preserves preferences, conflicts, and the last remote revision", async () => {
    const storage = createMemoryAdapter();
    const timestamp = new Date(NOW).toISOString();
    await storage.put("syncState", {
      id: SYNC_STATE_ID,
      deviceId: "device-1",
      lastRemoteRevision: "etag-1",
      lastSyncedAt: timestamp,
      preferences: { enabled: false, auto: true },
      conflicts: [
        {
          store: "studySets",
          id: "set-1",
          local: recordFor("studySets", "local"),
          remote: recordFor("studySets", "remote"),
          detectedAt: timestamp,
        },
      ],
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await recordSyncDeletion(
      storage,
      { kind: "reset", store: "progress", targetId: "set-1" },
      { now: () => new Date("2026-01-02T00:00:00.000Z") },
    );

    expect(await storage.get("syncState", SYNC_STATE_ID)).toMatchObject({
      deviceId: "device-1",
      lastRemoteRevision: "etag-1",
      lastSyncedAt: timestamp,
      preferences: { enabled: false, auto: true },
      conflicts: [expect.objectContaining({ id: "set-1" })],
      deletions: [
        expect.objectContaining({ kind: "reset", targetId: "set-1" }),
      ],
    });
  });

  it("rejects an empty target", async () => {
    const storage = createMemoryAdapter();
    await expect(
      recordSyncDeletion(storage, {
        kind: "record",
        store: "notes",
        targetId: " ",
      }),
    ).rejects.toThrow(/valid target/i);
  });
});

describe("review event metadata", () => {
  it("records unique event IDs, device identity, timestamps, and scheduler version", async () => {
    const storage = createMemoryAdapter();
    const service = createStudyService(storage, content(), {
      now: () => NOW,
    });
    const studySet = await service.create({
      name: "Sync-ready set",
      collectionIds: ["test-collection"],
      settings: DEFAULT_STUDY_SETTINGS,
    });

    await service.review(studySet.id, "item-1", true);
    await service.review(studySet.id, "item-1", false);

    const events = await storage.getAll("reviewHistory");
    const deviceId = await getOrCreateDeviceId(storage);

    expect(events).toHaveLength(2);
    expect(new Set(events.map((event) => event.id)).size).toBe(2);
    for (const event of events) {
      expect(event).toMatchObject({
        deviceId,
        reviewedAt: "2026-01-01T00:00:00.000Z",
        schedulingAlgorithm: SRS_SCHEDULING_ALGORITHM,
        schedulingVersion: SCHEDULING_ALGORITHM_VERSION,
        settings: DEFAULT_STUDY_SETTINGS,
      });
    }

    expect(
      await storage.get("progress", `progress:${studySet.id}:item-1`),
    ).toMatchObject({
      sync: { status: "pending", revision: 1 },
    });
  });

  it("records the simple review algorithm when the study set uses it", async () => {
    const storage = createMemoryAdapter();
    const service = createStudyService(storage, content(), {
      now: () => NOW,
    });
    const studySet = await service.create({
      name: "Simple set",
      collectionIds: ["test-collection"],
      settings: { ...DEFAULT_STUDY_SETTINGS, reviewMode: "simple" },
    });

    await service.review(studySet.id, "item-1", true);

    expect((await storage.getAll("reviewHistory"))[0]).toMatchObject({
      schedulingAlgorithm: SIMPLE_SCHEDULING_ALGORITHM,
      schedulingVersion: SCHEDULING_ALGORITHM_VERSION,
    });
  });
});
