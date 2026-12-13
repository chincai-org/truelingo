import { describe, expect, it } from "vitest";
import { createMemoryAdapter } from "../../src/storage/memory";
import { recordSyncDeletion, SYNC_STATE_ID } from "../../src/storage/sync";
import type {
  ReviewHistoryRecord,
  StorageAdapter,
  StudySetRecord,
  SyncStateRecord,
} from "../../src/storage/types";
import { DEFAULT_STUDY_SETTINGS } from "../../src/study/types";
import type { SyncCodec } from "../../src/sync/codec";
import {
  createSyncDocument,
  parseSyncDocument,
  type SyncDocument,
  type SyncDocumentData,
} from "../../src/sync/document";
import {
  createSyncEngine,
  REMOTE_OBJECT_COMPACTION_LIMIT,
} from "../../src/sync/engine";
import { createMemorySyncObjectProvider } from "../../src/sync/memory-provider";
import {
  type RemoteSyncSnapshot,
  type SyncProvider,
  SyncProviderError,
} from "../../src/sync/provider";

const NOW = "2026-01-01T00:00:00.000Z";

const codec: SyncCodec = {
  encode: async (document) => JSON.stringify(document),
  decode: async (payload) => parseSyncDocument(JSON.parse(payload)),
};

let objectKeyCounter = 0;

function emptyData(): SyncDocumentData {
  return {
    studySets: [],
    progress: [],
    reviewHistory: [],
    settings: [],
    bookmarks: [],
    notes: [],
    courseProgress: [],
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

function documentWith(
  data: Partial<SyncDocumentData>,
  deviceId = "device-b",
): SyncDocument {
  return createSyncDocument(
    { ...emptyData(), ...data },
    { deviceId, now: () => new Date(NOW) },
  );
}

function objects(provider: SyncProvider) {
  const store = provider.objects;
  if (store === undefined) {
    throw new Error("The test provider must expose object storage.");
  }
  return store;
}

async function seedObject(
  provider: SyncProvider,
  data: Partial<SyncDocumentData>,
): Promise<void> {
  objectKeyCounter += 1;
  await objects(provider).write(
    `segment_seed-${objectKeyCounter}`,
    JSON.stringify(documentWith(data)),
  );
}

async function readDocuments(
  provider: SyncProvider,
): Promise<Array<{ key: string; document: SyncDocument }>> {
  const store = objects(provider);
  const result: Array<{ key: string; document: SyncDocument }> = [];
  for (const key of await store.list()) {
    const snapshot = await store.read(key);
    if (snapshot !== undefined && snapshot.payload.length > 0) {
      result.push({
        key,
        document: parseSyncDocument(JSON.parse(snapshot.payload)),
      });
    }
  }
  return result;
}

function legacySnapshot(data: Partial<SyncDocumentData>): RemoteSyncSnapshot {
  return {
    revision: '"legacy-1"',
    payload: JSON.stringify(documentWith(data, "device-old")),
  };
}

function engineFor(
  storage: StorageAdapter,
  provider: SyncProvider,
  now: string = NOW,
) {
  return createSyncEngine({
    storage,
    provider,
    codec,
    now: () => new Date(now),
  });
}

describe("object-store synchronization", () => {
  it("uploads only the records that changed after the first segment", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncObjectProvider();
    await storage.put(
      "studySets",
      studySet("set-a", { sync: { status: "pending", revision: 0 } }),
    );

    await engineFor(storage, provider).synchronize();
    await storage.put(
      "studySets",
      studySet("set-b", { sync: { status: "pending", revision: 0 } }),
    );
    const second = await engineFor(storage, provider).synchronize();

    expect(second.uploaded).toBe(1);
    const documents = await readDocuments(provider);
    expect(documents).toHaveLength(2);
    expect(documents[0]?.document.data.studySets.map((set) => set.id)).toEqual([
      "set-a",
    ]);
    expect(documents[1]?.document.data.studySets.map((set) => set.id)).toEqual([
      "set-b",
    ]);
    expect(documents[1]?.document.data.reviewHistory).toEqual([]);
  });

  it("writes nothing when a run has no local changes", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncObjectProvider();
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );
    const engine = engineFor(storage, provider);

    const first = await engine.synchronize();
    const second = await engine.synchronize();

    expect(second.uploaded).toBe(0);
    expect(second.revision).toBe(first.revision);
    expect(await objects(provider).list()).toHaveLength(1);
  });

  it("does not re-upload replayed progress when nothing changed", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncObjectProvider();
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );
    await storage.put("progress", {
      id: "progress:set-1:item-1",
      studySetId: "set-1",
      itemId: "item-1",
      status: "correct",
      dueAt: "2026-01-02T00:00:00.000Z",
      intervalDays: 1,
      easeFactor: 2.5,
      repetitions: 1,
      lapses: 0,
      deferredNextSession: false,
      lastReviewedAt: NOW,
      updatedAt: NOW,
      sync: { status: "pending", revision: 0 },
    });
    await storage.put(
      "reviewHistory",
      reviewEvent("event-1", {
        settings: DEFAULT_STUDY_SETTINGS,
        sync: { status: "pending", revision: 0 },
      }),
    );
    const engine = engineFor(storage, provider);

    await engine.synchronize();
    const second = await engine.synchronize();

    // Replay reconstructs an identical progress record. Comparing it with the
    // remote copy must not manufacture a pending upload on every run.
    expect(second.uploaded).toBe(0);
    expect(await objects(provider).list()).toHaveLength(1);
  });

  it("does not re-upload a released card when nothing changed", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncObjectProvider();
    const releasedAt = "2026-01-01T00:01:00.000Z";
    const settings = {
      ...DEFAULT_STUDY_SETTINGS,
      reviewMode: "simple" as const,
      correctBehavior: "next_session" as const,
    };
    await storage.put(
      "studySets",
      studySet("set-1", {
        settings,
        sync: { status: "synced", revision: 1 },
      }),
    );
    await storage.put(
      "reviewHistory",
      reviewEvent("event-1", {
        settings,
        sync: { status: "synced", revision: 1 },
      }),
    );
    await storage.put("progress", {
      id: "progress:set-1:item-1",
      studySetId: "set-1",
      itemId: "item-1",
      status: "correct",
      dueAt: releasedAt,
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 1,
      lapses: 0,
      deferredNextSession: false,
      lastReviewedAt: NOW,
      releasedAt,
      updatedAt: releasedAt,
      sync: { status: "synced", revision: 1 },
    });
    const engine = engineFor(storage, provider);

    await engine.synchronize();
    const second = await engine.synchronize();

    expect(second.status).toBe("synced");
    expect(second.uploaded).toBe(0);
    expect(await objects(provider).list()).toHaveLength(1);
    expect(
      await storage.get("progress", "progress:set-1:item-1"),
    ).toMatchObject({
      deferredNextSession: false,
      dueAt: releasedAt,
      updatedAt: releasedAt,
    });
  });

  it("merges records and events from every segment", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncObjectProvider();
    await seedObject(provider, {
      studySets: [studySet("remote-set")],
    });
    await seedObject(provider, {
      reviewHistory: [reviewEvent("remote-event")],
    });

    const result = await engineFor(storage, provider).synchronize();

    expect(result.downloaded).toBe(2);
    expect(await storage.get("studySets", "remote-set")).toMatchObject({
      name: "Set remote-set",
    });
    expect(await storage.get("reviewHistory", "remote-event")).toBeDefined();
  });

  it("keeps the newest version when segments carry the same record", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncObjectProvider();
    await seedObject(provider, {
      studySets: [
        studySet("set-1", {
          name: "Older",
          updatedAt: "2026-01-01T00:00:00.000Z",
        }),
      ],
    });
    await seedObject(provider, {
      studySets: [
        studySet("set-1", {
          name: "Newer",
          updatedAt: "2026-01-02T00:00:00.000Z",
        }),
      ],
    });

    await engineFor(storage, provider).synchronize();

    expect(await storage.get("studySets", "set-1")).toMatchObject({
      name: "Newer",
    });
  });

  it("compacts many segments into one snapshot without losing data", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncObjectProvider();
    for (let index = 0; index < REMOTE_OBJECT_COMPACTION_LIMIT; index += 1) {
      await seedObject(provider, {
        studySets: [studySet(`seed-${index}`)],
      });
    }
    await storage.put(
      "studySets",
      studySet("local-new", { sync: { status: "pending", revision: 0 } }),
    );

    await engineFor(storage, provider).synchronize();

    const documents = await readDocuments(provider);
    expect(documents).toHaveLength(1);
    const ids = documents[0]?.document.data.studySets
      .map((set) => set.id)
      .sort();
    expect(ids).toEqual([
      "local-new",
      "seed-0",
      "seed-1",
      "seed-2",
      "seed-3",
      "seed-4",
      "seed-5",
      "seed-6",
      "seed-7",
    ]);
    expect(await storage.get("studySets", "seed-2")).toBeDefined();
  });

  it("propagates a study-set deletion to a peer over segments", async () => {
    const firstStorage = createMemoryAdapter();
    const secondStorage = createMemoryAdapter();
    const provider = createMemorySyncObjectProvider();
    await firstStorage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );
    await firstStorage.put(
      "reviewHistory",
      reviewEvent("event-1", { sync: { status: "pending", revision: 0 } }),
    );
    await engineFor(firstStorage, provider).synchronize();
    await engineFor(secondStorage, provider).synchronize();

    await recordSyncDeletion(
      firstStorage,
      { kind: "record", store: "studySets", targetId: "set-1" },
      { now: () => new Date(NOW) },
    );
    await engineFor(firstStorage, provider).synchronize();
    await engineFor(secondStorage, provider).synchronize();

    expect(await firstStorage.get("studySets", "set-1")).toBeUndefined();
    expect(await firstStorage.get("reviewHistory", "event-1")).toBeUndefined();
    expect(await secondStorage.get("studySets", "set-1")).toBeUndefined();
    expect(await secondStorage.get("reviewHistory", "event-1")).toBeUndefined();
  });

  it("migrates a legacy document past an empty object placeholder", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncObjectProvider(
      legacySnapshot({ studySets: [studySet("legacy-set")] }),
    );
    await objects(provider).write("segment_empty", "");

    await engineFor(storage, provider).synchronize();

    expect(await storage.get("studySets", "legacy-set")).toMatchObject({
      name: "Set legacy-set",
    });
    const documents = await readDocuments(provider);
    expect(
      documents
        .flatMap((entry) => entry.document.data.studySets)
        .map((set) => set.id),
    ).toContain("legacy-set");
  });

  it("migrates a legacy document once and ignores it afterwards", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncObjectProvider(
      legacySnapshot({ studySets: [studySet("legacy-set")] }),
    );
    await storage.put(
      "studySets",
      studySet("local-set", { sync: { status: "pending", revision: 0 } }),
    );

    await engineFor(storage, provider).synchronize();

    const migrated = await readDocuments(provider);
    expect(migrated).toHaveLength(1);
    expect(
      migrated[0]?.document.data.studySets.map((set) => set.id).sort(),
    ).toEqual(["legacy-set", "local-set"]);

    await provider.write(
      JSON.stringify(documentWith({ studySets: [studySet("stale-set")] })),
    );
    await engineFor(storage, provider).synchronize();

    expect(await storage.get("studySets", "stale-set")).toBeUndefined();
  });

  it("keeps install metadata such as preferences after a segment run", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncObjectProvider();
    await storage.put("syncState", {
      id: SYNC_STATE_ID,
      deviceId: "device-a",
      preferences: { enabled: false, auto: true },
      createdAt: NOW,
      updatedAt: NOW,
    } satisfies SyncStateRecord);
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );

    await engineFor(storage, provider).synchronize();

    expect(await storage.get("syncState", SYNC_STATE_ID)).toMatchObject({
      deviceId: "device-a",
      preferences: { enabled: false, auto: true },
    });
  });

  it("uploads a synced local record that is missing remotely", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncObjectProvider();
    await seedObject(provider, { studySets: [studySet("remote-set")] });
    await storage.put(
      "studySets",
      studySet("local-set", { sync: { status: "synced", revision: 2 } }),
    );

    await engineFor(storage, provider).synchronize();

    const latest = (await readDocuments(provider)).at(-1)?.document.data
      .studySets;
    expect(latest?.map((set) => set.id)).toContain("local-set");
    expect(await storage.get("studySets", "local-set")).toMatchObject({
      sync: { status: "synced" },
    });
  });

  it("rebuilds a full snapshot when listed objects are unreadable", async () => {
    const storage = createMemoryAdapter();
    const base = createMemorySyncObjectProvider();
    const store = objects(base);
    const provider: SyncProvider = {
      read: () => base.read(),
      write: (payload, options) => base.write(payload, options),
      objects: {
        ...store,
        // Models a concurrent compaction that removed every listed key before
        // this run could read it, leaving stale empty entries behind.
        list: async () => ["segment_gone"],
        read: async () => undefined,
      },
    };
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "synced", revision: 0 } }),
    );

    await engineFor(storage, provider).synchronize();

    const snapshots = (await store.list()).filter((key) =>
      key.startsWith("snapshot_"),
    );
    expect(snapshots).toHaveLength(1);
    const snapshot = await store.read(snapshots[0] ?? "");
    expect(
      parseSyncDocument(
        JSON.parse(snapshot?.payload ?? "null"),
      ).data.studySets.map((set) => set.id),
    ).toEqual(["set-1"]);
  });

  it("falls back to one document when object storage is unsupported", async () => {
    const storage = createMemoryAdapter();
    const base = createMemorySyncObjectProvider();
    const store = objects(base);
    const provider: SyncProvider = {
      read: () => base.read(),
      write: (payload, options) => base.write(payload, options),
      objects: {
        ...store,
        async list() {
          throw new SyncProviderError("Unsupported.", 405);
        },
      },
    };
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );

    const result = await engineFor(storage, provider).synchronize();

    expect(result.status).toBe("synced");
    const legacy = await provider.read();
    expect(legacy).toBeDefined();
    expect(
      parseSyncDocument(
        JSON.parse(legacy?.payload ?? "null"),
      ).data.studySets.map((set) => set.id),
    ).toEqual(["set-1"]);
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      sync: { status: "synced" },
    });
  });

  it("falls back when an object upload is unsupported", async () => {
    const storage = createMemoryAdapter();
    const base = createMemorySyncObjectProvider();
    const store = objects(base);
    const provider: SyncProvider = {
      read: () => base.read(),
      write: (payload, options) => base.write(payload, options),
      objects: {
        ...store,
        list: async () => [],
        async write() {
          throw new SyncProviderError("Unsupported.", 501);
        },
      },
    };
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );

    const result = await engineFor(storage, provider).synchronize();

    expect(result.status).toBe("synced");
    const legacy = await provider.read();
    expect(legacy).toBeDefined();
    expect(
      parseSyncDocument(
        JSON.parse(legacy?.payload ?? "null"),
      ).data.studySets.map((set) => set.id),
    ).toEqual(["set-1"]);
  });
});
