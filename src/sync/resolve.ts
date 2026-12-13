import { SYNC_STATE_ID } from "../storage/sync";
import type {
  PersistedSyncConflict,
  StorageAdapter,
  StorageWriteValues,
  StoredRecord,
  SyncRecordMetadata,
  SyncStateRecord,
} from "../storage/types";

export type SyncConflictChoice = "local" | "remote";

export interface ResolveSyncConflictOptions {
  readonly now?: () => Date;
}

export class SyncConflictResolutionError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "SyncConflictResolutionError";
  }
}

function forcedMetadata(
  existing: SyncRecordMetadata | undefined,
): SyncRecordMetadata {
  return {
    status: "pending",
    revision: (existing?.revision ?? -1) + 1,
    ...(existing?.remoteRevision === undefined
      ? {}
      : { remoteRevision: existing.remoteRevision }),
    force: true,
  };
}

function adoptedMetadata(
  existing: SyncRecordMetadata | undefined,
  annotation: string | undefined,
  syncedAt: string,
): SyncRecordMetadata {
  return {
    status: "synced",
    revision: existing?.revision ?? 0,
    ...(annotation === undefined ? {} : { remoteRevision: annotation }),
    lastSyncedAt: syncedAt,
  };
}

async function writeResolution(
  storage: StorageAdapter,
  store: PersistedSyncConflict["store"],
  record: StoredRecord,
  state: SyncStateRecord,
  remaining: readonly PersistedSyncConflict[],
  syncedAt: string,
): Promise<void> {
  const nextState: SyncStateRecord = {
    ...state,
    conflicts: remaining,
    updatedAt: syncedAt,
  };
  // One transaction so a failed write cannot drop a conflict without applying
  // the chosen version, or the reverse.
  await storage.writeAll({
    [store]: [record],
    syncState: [nextState],
  } as StorageWriteValues);
}

/**
 * Applies the user's choice for one persisted conflict. Keeping the local copy
 * marks it to win the next upload; adopting the remote copy writes it locally
 * and records it as already synchronized.
 */
export async function resolveSyncConflict(
  storage: StorageAdapter,
  conflict: Pick<PersistedSyncConflict, "store" | "id">,
  choice: SyncConflictChoice,
  options: ResolveSyncConflictOptions = {},
): Promise<void> {
  if (choice !== "local" && choice !== "remote") {
    throw new SyncConflictResolutionError("Unknown conflict resolution.");
  }

  const state = await storage.get("syncState", SYNC_STATE_ID);
  const persisted = state?.conflicts?.find(
    (candidate) =>
      candidate.store === conflict.store && candidate.id === conflict.id,
  );
  if (state === undefined || persisted === undefined) {
    throw new SyncConflictResolutionError(
      "That synchronization conflict is no longer pending.",
    );
  }

  const syncedAt = (options.now?.() ?? new Date()).toISOString();
  const remaining = (state.conflicts ?? []).filter(
    (candidate) =>
      candidate.store !== persisted.store || candidate.id !== persisted.id,
  );

  if (choice === "local") {
    const local = await storage.get(persisted.store, persisted.id);
    if (local === undefined) {
      throw new SyncConflictResolutionError(
        "The local version of that conflict no longer exists.",
      );
    }
    const forced = {
      ...local,
      sync: forcedMetadata(local.sync),
    };
    await writeResolution(
      storage,
      persisted.store,
      forced,
      state,
      remaining,
      syncedAt,
    );
    return;
  }

  if (persisted.remote.id !== persisted.id) {
    throw new SyncConflictResolutionError(
      "The remote version does not match the conflicted record.",
    );
  }
  const adopted = {
    ...persisted.remote,
    sync: adoptedMetadata(
      persisted.remote.sync ?? undefined,
      state.lastRemoteRevision,
      syncedAt,
    ),
  };
  await writeResolution(
    storage,
    persisted.store,
    adopted,
    state,
    remaining,
    syncedAt,
  );
}
