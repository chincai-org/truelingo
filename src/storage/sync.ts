import { createUniqueId } from "../core/id";
import type {
  PersistedSyncConflict,
  StorageAdapter,
  SyncDeletionRecord,
  SyncPreferences,
  SyncRecordMetadata,
  SyncStateRecord,
} from "./types";

/**
 * The install record is stored separately from user settings so a backup
 * restore cannot copy another device's identity over this install.
 */
export const SYNC_STATE_ID = "install";

export const LEGACY_DEVICE_ID = "legacy";
export const LEGACY_SCHEDULING_ALGORITHM = "legacy";
export const LEGACY_SCHEDULING_VERSION = 0;

export const SRS_SCHEDULING_ALGORITHM = "truelingo-srs";
export const SIMPLE_SCHEDULING_ALGORITHM = "truelingo-simple";
export const SCHEDULING_ALGORITHM_VERSION = 1;

export interface DeviceIdOptions {
  readonly createId?: (prefix: string) => string;
  readonly now?: () => Date;
}

/** New mutable records start pending; an explicit record wins over absence. */
export function pendingSyncMetadata(
  existing?: SyncRecordMetadata,
): SyncRecordMetadata {
  return {
    status: "pending",
    revision: (existing?.revision ?? -1) + 1,
    ...(existing?.remoteRevision === undefined
      ? {}
      : { remoteRevision: existing.remoteRevision }),
    ...(existing?.lastSyncedAt === undefined
      ? {}
      : { lastSyncedAt: existing.lastSyncedAt }),
    ...(existing?.force === true ? { force: true } : {}),
  };
}

export async function getOrCreateDeviceId(
  storage: StorageAdapter,
  options: DeviceIdOptions = {},
): Promise<string> {
  const existing = await storage.get("syncState", SYNC_STATE_ID);
  if (existing !== undefined && existing.deviceId.trim().length > 0) {
    return existing.deviceId;
  }

  const timestamp = (options.now?.() ?? new Date()).toISOString();
  const record: SyncStateRecord = {
    ...existing,
    id: SYNC_STATE_ID,
    deviceId: (options.createId ?? createUniqueId)("device"),
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
  await storage.put("syncState", record);
  return record.deviceId;
}

/** Propagated deletions and resets stored on the install record. */
export async function getSyncDeletions(
  storage: StorageAdapter,
): Promise<readonly SyncDeletionRecord[]> {
  const state = await storage.get("syncState", SYNC_STATE_ID);
  return state?.deletions ?? [];
}

export function syncDeletionId(
  kind: SyncDeletionRecord["kind"],
  store: SyncDeletionRecord["store"],
  targetId: string,
): string {
  return `${kind}:${store}:${targetId}`;
}

/**
 * Tombstones must outlive any device that might still hold a stale copy. Six
 * months balances that against an unbounded install record and document. A
 * device offline longer than this can resurrect a deleted record, so the
 * limit is deliberately generous and documented.
 */
export const SYNC_DELETION_RETENTION_MS = 180 * 24 * 60 * 60 * 1000;

/**
 * Drops tombstones older than the retention window. An unparsable clock keeps
 * every tombstone: losing deletion safety is worse than an unbounded list.
 */
export function pruneSyncDeletions(
  deletions: readonly SyncDeletionRecord[],
  nowIso: string,
  retentionMs: number = SYNC_DELETION_RETENTION_MS,
): readonly SyncDeletionRecord[] {
  const now = Date.parse(nowIso);
  if (
    !Number.isFinite(now) ||
    !Number.isFinite(retentionMs) ||
    retentionMs < 0
  ) {
    return deletions;
  }
  const cutoff = now - retentionMs;
  return deletions.filter((deletion) => {
    const deletedAt = Date.parse(deletion.deletedAt);
    return !Number.isFinite(deletedAt) || deletedAt >= cutoff;
  });
}

export interface SyncDeletionInput {
  readonly kind: SyncDeletionRecord["kind"];
  readonly store: SyncDeletionRecord["store"];
  readonly targetId: string;
}

export interface RecordSyncDeletionOptions extends DeviceIdOptions {}

/**
 * Records a record deletion or a progress reset. The tombstone survives until
 * every device has observed it, so a later merge cannot resurrect the data.
 * A newer tombstone for the same target replaces the previous one.
 */
export async function recordSyncDeletion(
  storage: StorageAdapter,
  input: SyncDeletionInput,
  options: RecordSyncDeletionOptions = {},
): Promise<SyncDeletionRecord> {
  if (
    (input.kind !== "record" && input.kind !== "reset") ||
    input.targetId.trim().length === 0
  ) {
    throw new TypeError("A synchronization deletion needs a valid target.");
  }
  const existing = await storage.get("syncState", SYNC_STATE_ID);
  const deviceId =
    existing !== undefined && existing.deviceId.trim().length > 0
      ? existing.deviceId
      : (options.createId ?? createUniqueId)("device");
  const deletedAt = (options.now?.() ?? new Date()).toISOString();
  const deletion: SyncDeletionRecord = {
    id: syncDeletionId(input.kind, input.store, input.targetId),
    kind: input.kind,
    store: input.store,
    targetId: input.targetId,
    deletedAt,
    deviceId,
  };
  const deletions = [
    ...(existing?.deletions ?? []).filter(
      (candidate) => candidate.id !== deletion.id,
    ),
    deletion,
  ];
  const record: SyncStateRecord = {
    ...existing,
    id: SYNC_STATE_ID,
    deviceId,
    deletions,
    createdAt: existing?.createdAt ?? deletedAt,
    updatedAt: deletedAt,
  };
  await storage.put("syncState", record);
  return deletion;
}

/** Locally persisted conflicts, newest run may replace the previous list. */
export async function getSyncConflicts(
  storage: StorageAdapter,
): Promise<readonly PersistedSyncConflict[]> {
  const state = await storage.get("syncState", SYNC_STATE_ID);
  return state?.conflicts ?? [];
}

/**
 * Synchronization is opt-in per install. Defaults keep the existing manual
 * behavior: the panel is available and automatic repetition is off.
 */
export const DEFAULT_SYNC_PREFERENCES: SyncPreferences = Object.freeze({
  enabled: true,
  auto: false,
});

function readPreferences(state: SyncStateRecord | undefined): SyncPreferences {
  const enabled = state?.preferences?.enabled;
  const auto = state?.preferences?.auto;
  return {
    enabled: typeof enabled === "boolean" ? enabled : true,
    auto: typeof auto === "boolean" ? auto : false,
  };
}

export async function getSyncPreferences(
  storage: StorageAdapter,
): Promise<SyncPreferences> {
  return readPreferences(await storage.get("syncState", SYNC_STATE_ID));
}

export interface SetSyncPreferencesOptions {
  readonly now?: () => Date;
  readonly createId?: (prefix: string) => string;
}

/**
 * Preferences live on the install record, which is excluded from backups and
 * synchronization. Disabling synchronization therefore cannot spread to other
 * devices.
 */
export async function setSyncPreferences(
  storage: StorageAdapter,
  patch: Partial<SyncPreferences>,
  options: SetSyncPreferencesOptions = {},
): Promise<SyncPreferences> {
  const existing = await storage.get("syncState", SYNC_STATE_ID);
  const current = readPreferences(existing);
  const next: SyncPreferences = {
    enabled:
      patch.enabled === undefined ? current.enabled : patch.enabled === true,
    auto: patch.auto === undefined ? current.auto : patch.auto === true,
  };
  const timestamp = (options.now?.() ?? new Date()).toISOString();
  const existingDeviceId = existing?.deviceId;
  const record: SyncStateRecord = {
    id: SYNC_STATE_ID,
    deviceId:
      existingDeviceId !== undefined && existingDeviceId.trim().length > 0
        ? existingDeviceId
        : (options.createId ?? createUniqueId)("device"),
    ...(existing?.lastRemoteRevision === undefined
      ? {}
      : { lastRemoteRevision: existing.lastRemoteRevision }),
    ...(existing?.lastSyncedAt === undefined
      ? {}
      : { lastSyncedAt: existing.lastSyncedAt }),
    ...(existing?.conflicts === undefined
      ? {}
      : { conflicts: existing.conflicts }),
    ...(existing?.deletions === undefined
      ? {}
      : { deletions: existing.deletions }),
    preferences: next,
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
  await storage.put("syncState", record);
  return next;
}
