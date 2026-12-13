import { describe, expect, it } from "vitest";
import { createMemoryAdapter } from "../../src/storage/memory";
import { getSyncConflicts, SYNC_STATE_ID } from "../../src/storage/sync";
import type { StudySetRecord } from "../../src/storage/types";
import { DEFAULT_STUDY_SETTINGS } from "../../src/study/types";
import { createSyncEngine } from "../../src/sync/engine";
import { createMemorySyncProvider } from "../../src/sync/memory-provider";
import {
  resolveSyncConflict,
  SyncConflictResolutionError,
} from "../../src/sync/resolve";

const NOW = "2026-01-01T00:00:00.000Z";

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

async function conflicted() {
  const storage = createMemoryAdapter();
  const provider = createMemorySyncProvider();
  const remoteDocument = {
    version: 1,
    deviceId: "device-b",
    generatedAt: NOW,
    data: {
      studySets: [
        studySet("set-1", {
          name: "Remote",
          updatedAt: "2026-01-03T00:00:00.000Z",
          sync: { status: "synced", revision: 2 },
        }),
      ],
      progress: [],
      reviewHistory: [],
      settings: [],
      bookmarks: [],
      notes: [],
      courseProgress: [],
    },
  };
  await provider.write(JSON.stringify(remoteDocument));
  await storage.put(
    "studySets",
    studySet("set-1", {
      name: "Local",
      updatedAt: "2026-01-02T00:00:00.000Z",
      sync: { status: "pending", revision: 3 },
    }),
  );
  const engine = createSyncEngine({
    storage,
    provider,
    codec: {
      encode: async (document) => JSON.stringify(document),
      decode: async (payload) => JSON.parse(payload),
    },
  });
  await engine.synchronize();
  const [conflict] = await getSyncConflicts(storage);
  if (conflict === undefined) {
    throw new Error("Expected a conflict.");
  }
  return { storage, provider, engine, conflict };
}

describe("sync conflict resolution", () => {
  it("keeps the local version and uploads it on the next run", async () => {
    const { storage, provider, engine, conflict } = await conflicted();

    await resolveSyncConflict(storage, conflict, "local", {
      now: () => new Date(NOW),
    });

    expect(await getSyncConflicts(storage)).toEqual([]);
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      name: "Local",
      sync: { status: "pending", force: true },
    });

    const result = await engine.synchronize();

    expect(result.status).toBe("synced");
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      name: "Local",
      sync: { status: "synced" },
    });
    const remote = await provider.read();
    const document = JSON.parse(remote?.payload ?? "null") as {
      data: { studySets: StudySetRecord[] };
    };
    expect(document.data.studySets[0]?.name).toBe("Local");
  });

  it("adopts the remote version without an upload", async () => {
    const { storage, provider, engine, conflict } = await conflicted();

    await resolveSyncConflict(storage, conflict, "remote", {
      now: () => new Date(NOW),
    });

    expect(await getSyncConflicts(storage)).toEqual([]);
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      name: "Remote",
      sync: { status: "synced" },
    });

    const result = await engine.synchronize();

    expect(result.status).toBe("synced");
    expect(result.uploaded).toBe(0);
    const remote = await provider.read();
    const document = JSON.parse(remote?.payload ?? "null") as {
      data: { studySets: StudySetRecord[] };
    };
    expect(document.data.studySets[0]?.name).toBe("Remote");
  });

  it("rejects a conflict that is not currently persisted", async () => {
    const storage = createMemoryAdapter();

    await expect(
      resolveSyncConflict(
        storage,
        { store: "studySets", id: "set-1" },
        "local",
      ),
    ).rejects.toThrow(SyncConflictResolutionError);
    expect(await storage.get("syncState", SYNC_STATE_ID)).toBeUndefined();
  });
});
