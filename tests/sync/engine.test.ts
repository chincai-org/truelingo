import { describe, expect, it } from "vitest";
import { createMemoryAdapter } from "../../src/storage/memory";
import {
  getSyncPreferences,
  recordSyncDeletion,
  SYNC_STATE_ID,
  setSyncPreferences,
} from "../../src/storage/sync";
import type {
  ProgressRecord,
  ReviewHistoryRecord,
  StorageAdapter,
  StudySetRecord,
} from "../../src/storage/types";
import { DEFAULT_STUDY_SETTINGS } from "../../src/study/types";
import type { SyncCodec } from "../../src/sync/codec";
import {
  createSyncDocument,
  parseSyncDocument,
  type SyncDocumentData,
} from "../../src/sync/document";
import { createSyncEngine } from "../../src/sync/engine";
import { createMemorySyncProvider } from "../../src/sync/memory-provider";
import {
  type SyncProvider,
  SyncProviderAuthError,
  SyncProviderConflictError,
  SyncProviderNetworkError,
} from "../../src/sync/provider";

const NOW = "2026-01-01T00:00:00.000Z";

const codec: SyncCodec = {
  encode: async (document) => JSON.stringify(document),
  decode: async (payload) => parseSyncDocument(JSON.parse(payload)),
};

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

function progressRecord(
  id: string,
  overrides: Partial<ProgressRecord> = {},
): ProgressRecord {
  return {
    id,
    studySetId: "set-1",
    itemId: "item-1",
    status: "correct",
    dueAt: null,
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 1,
    lapses: 0,
    deferredNextSession: false,
    lastReviewedAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

async function seedRemote(
  provider: ReturnType<typeof createMemorySyncProvider>,
  data: Partial<SyncDocumentData>,
): Promise<string> {
  const document = createSyncDocument(
    { ...emptyData(), ...data },
    { deviceId: "device-b", now: () => new Date(NOW) },
  );
  const snapshot = await provider.write(JSON.stringify(document));
  return snapshot.revision;
}

describe("incremental synchronization engine", () => {
  it("uploads pending local records and marks them synced", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );

    const result = await createSyncEngine({
      storage,
      provider,
      codec,
    }).synchronize();

    expect(result.status).toBe("synced");
    expect(result.uploaded).toBe(1);
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      sync: {
        status: "synced",
        revision: 0,
        remoteRevision: result.revision,
        lastSyncedAt: expect.any(String),
      },
    });
    const remote = await provider.read();
    expect(remote).toBeDefined();
    const document = parseSyncDocument(JSON.parse(remote?.payload ?? "null"));
    expect(document.data.studySets.map((record) => record.id)).toEqual([
      "set-1",
    ]);
  });

  it("keeps a local edit made while the upload is in flight", async () => {
    const storage = createMemoryAdapter();
    const base = createMemorySyncProvider();
    await storage.put(
      "studySets",
      studySet("set-1", {
        name: "before",
        sync: { status: "pending", revision: 0 },
      }),
    );

    let edited = false;
    const provider: SyncProvider = {
      read: () => base.read(),
      async write(payload, options) {
        const snapshot = await base.write(payload, options);
        if (!edited) {
          edited = true;
          await storage.put(
            "studySets",
            studySet("set-1", {
              name: "after",
              sync: { status: "pending", revision: 1 },
            }),
          );
        }
        return snapshot;
      },
    };

    await createSyncEngine({ storage, provider, codec }).synchronize();

    // The in-flight edit was not overwritten by the stale synced copy.
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      name: "after",
      sync: { status: "pending", revision: 1 },
    });
  });

  it("is idempotent when run twice without local changes", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );
    await storage.put("reviewHistory", reviewEvent("event-1"));
    const engine = createSyncEngine({ storage, provider, codec });

    const first = await engine.synchronize();
    const second = await engine.synchronize();

    expect(second.uploaded).toBe(0);
    expect(second.revision).toBe(first.revision);
    const remote = await provider.read();
    const document = parseSyncDocument(JSON.parse(remote?.payload ?? "null"));
    expect(
      document.data.reviewHistory.filter((event) => event.id === "event-1"),
    ).toHaveLength(1);
  });

  it("adopts remote-only records and review events", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    const revision = await seedRemote(provider, {
      studySets: [
        studySet("remote-set", {
          sync: { status: "synced", revision: 2 },
        }),
      ],
      reviewHistory: [reviewEvent("remote-event")],
    });

    const result = await createSyncEngine({
      storage,
      provider,
      codec,
    }).synchronize();

    expect(result.downloaded).toBe(2);
    expect(result.revision).toBe(revision);
    expect(await storage.get("studySets", "remote-set")).toMatchObject({
      sync: { status: "synced", remoteRevision: revision },
    });
    expect(await storage.get("reviewHistory", "remote-event")).toBeDefined();
  });

  it("preserves concurrent review events from both devices", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    await seedRemote(provider, {
      reviewHistory: [reviewEvent("remote-event", { deviceId: "device-b" })],
    });
    await storage.put("reviewHistory", reviewEvent("local-event"));

    const result = await createSyncEngine({
      storage,
      provider,
      codec,
    }).synchronize();

    expect(result.uploaded).toBe(1);
    expect(result.downloaded).toBe(1);
    const ids = (await storage.getAll("reviewHistory"))
      .map((event) => event.id)
      .sort();
    expect(ids).toEqual(["local-event", "remote-event"]);
    const remote = await provider.read();
    const document = parseSyncDocument(JSON.parse(remote?.payload ?? "null"));
    expect(document.data.reviewHistory).toHaveLength(2);
  });

  it("uploads a newer pending edit over the last synced remote copy", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    await seedRemote(provider, {
      studySets: [
        studySet("set-1", {
          name: "Before edit",
          updatedAt: "2026-01-01T00:00:00.000Z",
          sync: { status: "synced", revision: 1 },
        }),
      ],
    });
    await storage.put(
      "studySets",
      studySet("set-1", {
        name: "After edit",
        updatedAt: "2026-01-02T00:00:00.000Z",
        sync: { status: "pending", revision: 2 },
      }),
    );

    const result = await createSyncEngine({
      storage,
      provider,
      codec,
    }).synchronize();

    expect(result.status).toBe("synced");
    expect(result.conflicts).toEqual([]);
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      name: "After edit",
      sync: { status: "synced" },
    });
    const remote = await provider.read();
    const document = parseSyncDocument(JSON.parse(remote?.payload ?? "null"));
    expect(document.data.studySets[0]?.name).toBe("After edit");
  });

  it("adopts a newer remote change when the local copy has no pending edit", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    await seedRemote(provider, {
      studySets: [
        studySet("set-1", {
          name: "Remote change",
          updatedAt: "2026-01-03T00:00:00.000Z",
          sync: { status: "synced", revision: 2 },
        }),
      ],
    });
    await storage.put(
      "studySets",
      studySet("set-1", {
        name: "Last synced",
        updatedAt: "2026-01-01T00:00:00.000Z",
        sync: { status: "synced", revision: 1 },
      }),
    );

    const result = await createSyncEngine({
      storage,
      provider,
      codec,
    }).synchronize();

    expect(result.status).toBe("synced");
    expect(result.downloaded).toBe(1);
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      name: "Remote change",
      sync: { status: "synced" },
    });
  });

  it("keeps both versions when a mutable record conflicts", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    const revision = await seedRemote(provider, {
      studySets: [
        studySet("set-1", {
          name: "Remote",
          updatedAt: "2026-01-03T00:00:00.000Z",
          sync: { status: "synced", revision: 2 },
        }),
      ],
    });
    await storage.put(
      "studySets",
      studySet("set-1", {
        name: "Local",
        updatedAt: "2026-01-02T00:00:00.000Z",
        sync: { status: "pending", revision: 3 },
      }),
    );

    const result = await createSyncEngine({
      storage,
      provider,
      codec,
    }).synchronize();

    expect(result.status).toBe("conflict");
    expect(result.conflicts).toEqual([{ store: "studySets", id: "set-1" }]);
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      name: "Local",
      sync: { status: "pending", revision: 3 },
    });
    const remote = await provider.read();
    expect(remote?.revision).toBe(revision);
    const document = parseSyncDocument(JSON.parse(remote?.payload ?? "null"));
    expect(document.data.studySets[0]?.name).toBe("Remote");
  });

  it("persists unresolved conflicts with both versions for later review", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    await seedRemote(provider, {
      studySets: [
        studySet("set-1", {
          name: "Remote",
          updatedAt: "2026-01-03T00:00:00.000Z",
          sync: { status: "synced", revision: 2 },
        }),
      ],
    });
    await storage.put(
      "studySets",
      studySet("set-1", {
        name: "Local",
        updatedAt: "2026-01-02T00:00:00.000Z",
        sync: { status: "pending", revision: 3 },
      }),
    );

    await createSyncEngine({ storage, provider, codec }).synchronize();

    const state = await storage.get("syncState", SYNC_STATE_ID);
    expect(state?.conflicts).toHaveLength(1);
    expect(state?.conflicts?.[0]).toMatchObject({
      store: "studySets",
      id: "set-1",
      local: { name: "Local" },
      remote: { name: "Remote" },
      detectedAt: expect.any(String),
    });
  });

  it("clears persisted conflicts after the local copy is reconciled", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    await seedRemote(provider, {
      studySets: [
        studySet("set-1", {
          name: "Remote",
          updatedAt: "2026-01-03T00:00:00.000Z",
          sync: { status: "synced", revision: 2 },
        }),
      ],
    });
    await storage.put(
      "studySets",
      studySet("set-1", {
        name: "Local",
        updatedAt: "2026-01-02T00:00:00.000Z",
        sync: { status: "pending", revision: 3 },
      }),
    );
    const engine = createSyncEngine({ storage, provider, codec });
    await engine.synchronize();

    await storage.put(
      "studySets",
      studySet("set-1", {
        name: "Remote",
        updatedAt: "2026-01-03T00:00:00.000Z",
        sync: { status: "pending", revision: 4 },
      }),
    );
    const result = await engine.synchronize();

    expect(result.conflicts).toEqual([]);
    const state = await storage.get("syncState", SYNC_STATE_ID);
    expect(state?.conflicts).toBeUndefined();
  });

  it("keeps queued changes when the provider is offline and syncs after retry", async () => {
    const storage = createMemoryAdapter();
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );
    const offline: SyncProvider = {
      read: async () => {
        throw new SyncProviderNetworkError("offline");
      },
      write: async () => {
        throw new SyncProviderNetworkError("offline");
      },
    };

    await expect(
      createSyncEngine({ storage, provider: offline, codec }).synchronize(),
    ).rejects.toThrow(SyncProviderNetworkError);
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      sync: { status: "pending" },
    });

    const provider = createMemorySyncProvider();
    const result = await createSyncEngine({
      storage,
      provider,
      codec,
    }).synchronize();

    expect(result.uploaded).toBe(1);
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      sync: { status: "synced" },
    });
  });

  it("recovers from an interrupted local apply after a successful upload", async () => {
    const storage = createMemoryAdapter();
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );
    await storage.put("reviewHistory", reviewEvent("event-1"));
    const provider = createMemorySyncProvider();
    let failed = false;
    const flakyStorage: StorageAdapter = {
      ...storage,
      writeAll: async (values, options) => {
        if (!failed) {
          failed = true;
          throw new Error("disk unavailable");
        }
        return storage.writeAll(values, options);
      },
    };

    await expect(
      createSyncEngine({
        storage: flakyStorage,
        provider,
        codec,
      }).synchronize(),
    ).rejects.toThrow(/disk unavailable/);

    const uploaded = parseSyncDocument(
      JSON.parse((await provider.read())?.payload ?? "null"),
    );
    expect(uploaded.data.studySets).toHaveLength(1);
    expect(uploaded.data.reviewHistory).toHaveLength(1);

    const result = await createSyncEngine({
      storage,
      provider,
      codec,
    }).synchronize();

    expect(result.uploaded).toBe(1);
    const retried = parseSyncDocument(
      JSON.parse((await provider.read())?.payload ?? "null"),
    );
    expect(retried.data.studySets).toHaveLength(1);
    expect(retried.data.reviewHistory).toHaveLength(1);
  });

  it("synchronizes after authorization returns without losing queued changes", async () => {
    const storage = createMemoryAdapter();
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );
    const unauthorized: SyncProvider = {
      read: async () => {
        throw new SyncProviderAuthError("expired token");
      },
      write: async () => {
        throw new SyncProviderAuthError("expired token");
      },
    };

    await expect(
      createSyncEngine({
        storage,
        provider: unauthorized,
        codec,
      }).synchronize(),
    ).rejects.toThrow(SyncProviderAuthError);
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      sync: { status: "pending" },
    });

    const result = await createSyncEngine({
      storage,
      provider: createMemorySyncProvider(),
      codec,
    }).synchronize();
    expect(result.uploaded).toBe(1);
  });

  it("retries once after a stale revision conflict", async () => {
    const storage = createMemoryAdapter();
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );
    const base = createMemorySyncProvider();
    let writes = 0;
    const flaky: SyncProvider = {
      read: () => base.read(),
      write: async (payload, options) => {
        writes += 1;
        if (writes === 1) {
          throw new SyncProviderConflictError("stale");
        }
        return base.write(payload, options);
      },
    };

    const result = await createSyncEngine({
      storage,
      provider: flaky,
      codec,
    }).synchronize();

    expect(writes).toBe(2);
    expect(result.uploaded).toBe(1);
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      sync: { status: "synced" },
    });
  });

  it("keeps local data when a remote download cannot be decoded", async () => {
    const storage = createMemoryAdapter();
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );
    const provider = createMemorySyncProvider();
    await provider.write("truncated");

    await expect(
      createSyncEngine({ storage, provider, codec }).synchronize(),
    ).rejects.toThrow();
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      sync: { status: "pending", revision: 0 },
    });
  });

  it("keeps local-only preferences across a synchronization", async () => {
    const storage = createMemoryAdapter();
    await setSyncPreferences(storage, { enabled: false, auto: true });
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );

    await createSyncEngine({
      storage,
      provider: createMemorySyncProvider(),
      codec,
    }).synchronize();

    expect(await getSyncPreferences(storage)).toEqual({
      enabled: false,
      auto: true,
    });
    expect(await storage.get("syncState", SYNC_STATE_ID)).toMatchObject({
      preferences: { enabled: false, auto: true },
    });
  });

  it("uploads a local deletion and removes the remote copy", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    await seedRemote(provider, {
      studySets: [studySet("set-1")],
      progress: [progressRecord("progress:set-1:item-1")],
      reviewHistory: [reviewEvent("event-1")],
    });
    await storage.put("studySets", studySet("set-1"));
    await recordSyncDeletion(
      storage,
      { kind: "record", store: "studySets", targetId: "set-1" },
      { now: () => new Date("2026-01-02T00:00:00.000Z") },
    );

    await createSyncEngine({
      storage,
      provider,
      codec,
      now: () => new Date("2026-01-03T00:00:00.000Z"),
    }).synchronize();

    expect(await storage.get("studySets", "set-1")).toBeUndefined();
    const remote = await provider.read();
    const document = parseSyncDocument(JSON.parse(remote?.payload ?? "null"));
    expect(document.data.studySets).toEqual([]);
    expect(document.data.progress).toEqual([]);
    expect(document.data.reviewHistory).toEqual([]);
    expect(document.data.deletions).toHaveLength(1);
  });

  it("applies a remote deletion without resurrecting the record", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    await seedRemote(provider, {
      studySets: [studySet("set-1")],
      deletions: [
        {
          id: "record:studySets:set-1",
          kind: "record",
          store: "studySets",
          targetId: "set-1",
          deletedAt: "2026-01-02T00:00:00.000Z",
          deviceId: "device-b",
        },
      ],
    });
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );

    const result = await createSyncEngine({
      storage,
      provider,
      codec,
      now: () => new Date("2026-01-03T00:00:00.000Z"),
    }).synchronize();

    expect(result.uploaded).toBe(0);
    expect(await storage.get("studySets", "set-1")).toBeUndefined();
    expect(await storage.get("syncState", SYNC_STATE_ID)).toMatchObject({
      deletions: [
        expect.objectContaining({ targetId: "set-1", kind: "record" }),
      ],
    });
  });

  it("applies an expired tombstone before pruning it", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    await seedRemote(provider, {
      studySets: [
        studySet("set-1", {
          updatedAt: "2024-01-01T00:00:00.000Z",
          createdAt: "2024-01-01T00:00:00.000Z",
        }),
      ],
    });
    await storage.put(
      "studySets",
      studySet("set-1", {
        updatedAt: "2024-01-01T00:00:00.000Z",
        createdAt: "2024-01-01T00:00:00.000Z",
      }),
    );
    await recordSyncDeletion(
      storage,
      { kind: "record", store: "studySets", targetId: "set-1" },
      { now: () => new Date("2025-01-01T00:00:00.000Z") },
    );

    await createSyncEngine({
      storage,
      provider,
      codec,
      now: () => new Date(NOW),
    }).synchronize();

    // The tombstone is more than six months old, but the stale record must
    // still be removed before the tombstone leaves the install record.
    expect(await storage.get("studySets", "set-1")).toBeUndefined();
    const state = await storage.get("syncState", SYNC_STATE_ID);
    expect(state?.deletions ?? []).toEqual([]);
  });

  it("keeps a fresh tombstone after it is applied", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    await seedRemote(provider, {
      studySets: [
        studySet("set-1", {
          updatedAt: "2025-12-01T00:00:00.000Z",
          createdAt: "2025-12-01T00:00:00.000Z",
        }),
      ],
    });
    await storage.put(
      "studySets",
      studySet("set-1", {
        updatedAt: "2025-12-01T00:00:00.000Z",
        createdAt: "2025-12-01T00:00:00.000Z",
      }),
    );
    await recordSyncDeletion(
      storage,
      { kind: "record", store: "studySets", targetId: "set-1" },
      { now: () => new Date("2025-12-15T00:00:00.000Z") },
    );

    await createSyncEngine({
      storage,
      provider,
      codec,
      now: () => new Date(NOW),
    }).synchronize();

    expect(await storage.get("studySets", "set-1")).toBeUndefined();
    expect(await storage.get("syncState", SYNC_STATE_ID)).toMatchObject({
      deletions: [expect.objectContaining({ targetId: "set-1" })],
    });
  });

  it("replays progress after a reset instead of trusting a stale record", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    const resetAt = "2026-01-02T00:00:00.000Z";
    const reviewedAt = "2026-01-03T00:00:00.000Z";
    await seedRemote(provider, {
      studySets: [studySet("set-1")],
      progress: [
        progressRecord("progress:set-1:item-1", {
          repetitions: 9,
          lastReviewedAt: NOW,
          updatedAt: NOW,
          sync: { status: "synced", revision: 1 },
        }),
      ],
    });
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "synced", revision: 1 } }),
    );
    await storage.put(
      "reviewHistory",
      reviewEvent("event-after-reset", {
        reviewedAt,
      }),
    );
    await recordSyncDeletion(
      storage,
      { kind: "reset", store: "progress", targetId: "set-1" },
      { now: () => new Date(resetAt) },
    );

    await createSyncEngine({ storage, provider, codec }).synchronize();

    expect(
      await storage.get("progress", "progress:set-1:item-1"),
    ).toMatchObject({
      repetitions: 1,
      lastReviewedAt: reviewedAt,
      sync: { status: "synced" },
    });
    const remote = await provider.read();
    const document = parseSyncDocument(JSON.parse(remote?.payload ?? "null"));
    expect(document.data.progress).toEqual([
      expect.objectContaining({ repetitions: 1, lastReviewedAt: reviewedAt }),
    ]);
  });

  it("replays recorded progress instead of trusting a newer contradictory record", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    const reviewedAt = "2026-01-03T00:00:00.000Z";
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "synced", revision: 1 } }),
    );
    await storage.put(
      "progress",
      progressRecord("progress:set-1:item-1", {
        repetitions: 99,
        updatedAt: "2026-01-10T00:00:00.000Z",
        sync: { status: "synced", revision: 1 },
      }),
    );
    await storage.put(
      "reviewHistory",
      reviewEvent("event-with-settings", {
        reviewedAt,
        settings: DEFAULT_STUDY_SETTINGS,
      }),
    );

    await createSyncEngine({ storage, provider, codec }).synchronize();

    expect(
      await storage.get("progress", "progress:set-1:item-1"),
    ).toMatchObject({
      repetitions: 1,
      lastReviewedAt: reviewedAt,
      sync: { status: "synced" },
    });
  });

  it("keeps a session release that happened after the replayed review", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    const resetAt = "2026-01-02T00:00:00.000Z";
    const reviewedAt = "2026-01-03T00:00:00.000Z";
    const releasedAt = "2026-01-04T00:00:00.000Z";
    await storage.put(
      "studySets",
      studySet("set-1", {
        settings: {
          ...DEFAULT_STUDY_SETTINGS,
          reviewMode: "simple",
          correctBehavior: "next_session",
        },
        sync: { status: "synced", revision: 1 },
      }),
    );
    await storage.put(
      "reviewHistory",
      reviewEvent("event-after-reset", {
        reviewedAt,
      }),
    );
    await storage.put(
      "progress",
      progressRecord("progress:set-1:item-1", {
        dueAt: releasedAt,
        deferredNextSession: false,
        lastReviewedAt: reviewedAt,
        updatedAt: releasedAt,
        sync: { status: "pending", revision: 1 },
      }),
    );
    await recordSyncDeletion(
      storage,
      { kind: "reset", store: "progress", targetId: "set-1" },
      { now: () => new Date(resetAt) },
    );

    await createSyncEngine({ storage, provider, codec }).synchronize();

    expect(
      await storage.get("progress", "progress:set-1:item-1"),
    ).toMatchObject({
      dueAt: releasedAt,
      deferredNextSession: false,
      lastReviewedAt: reviewedAt,
    });
  });
});
