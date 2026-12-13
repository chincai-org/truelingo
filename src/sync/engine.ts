import { createUniqueId } from "../core/id";
import {
  getOrCreateDeviceId,
  getSyncDeletions,
  pendingSyncMetadata,
  pruneSyncDeletions,
  SYNC_STATE_ID,
} from "../storage/sync";
import type {
  BookmarkRecord,
  CourseProgressRecord,
  NoteRecord,
  PersistedSyncConflict,
  ProgressRecord,
  ReviewHistoryRecord,
  SettingRecord,
  StorageAdapter,
  StorageWriteValues,
  StoredRecord,
  StudySetRecord,
  SyncDeletionRecord,
  SyncMutableStoreName,
  SyncRecordMetadata,
  SyncStateRecord,
} from "../storage/types";
import type { SyncCodec } from "./codec";
import { applySyncDeletions, mergeSyncDeletions } from "./deletions";
import { createSyncDocument, type SyncDocumentData } from "./document";
import { mergeReviewEvents } from "./merge";
import {
  type RemoteSyncSnapshot,
  type SyncObjectStore,
  type SyncProvider,
  SyncProviderConflictError,
  SyncProviderError,
} from "./provider";
import { replayProgress } from "./replay";

export type SyncMutableStore = SyncMutableStoreName;

/** Segment count that triggers a full snapshot rewrite. */
export const REMOTE_OBJECT_COMPACTION_LIMIT = 8;

export interface SyncConflictSummary {
  readonly store: SyncMutableStore;
  readonly id: string;
}

export interface SyncRunResult {
  /** `conflict` means safe changes synced but unresolved records remain. */
  readonly status: "synced" | "conflict";
  readonly revision: string;
  readonly uploaded: number;
  readonly downloaded: number;
  readonly conflicts: readonly SyncConflictSummary[];
}

export interface SyncEngineOptions {
  readonly storage: StorageAdapter;
  readonly provider: SyncProvider;
  readonly codec: SyncCodec;
  readonly now?: () => Date;
}

export interface SyncEngine {
  synchronize(): Promise<SyncRunResult>;
}

interface LocalData {
  readonly studySets: readonly StudySetRecord[];
  readonly progress: readonly ProgressRecord[];
  readonly reviewHistory: readonly ReviewHistoryRecord[];
  readonly settings: readonly SettingRecord[];
  readonly bookmarks: readonly BookmarkRecord[];
  readonly notes: readonly NoteRecord[];
  readonly courseProgress: readonly CourseProgressRecord[];
}

interface StoreOutcome<T extends StoredRecord> {
  /** Full local view used in the uploaded document, with conflicts kept remote. */
  readonly upload: readonly T[];
  /** Pending local records that this run can upload. */
  readonly pending: readonly T[];
  /** Remote-only records adopted this run. */
  readonly downloaded: readonly T[];
  readonly conflicts: readonly PersistedSyncConflict[];
}

interface PreparedRun {
  readonly timestamp: string;
  readonly deletions: readonly SyncDeletionRecord[];
  readonly outcomes: {
    readonly studySets: StoreOutcome<StudySetRecord>;
    readonly progress: StoreOutcome<ProgressRecord>;
    readonly settings: StoreOutcome<SettingRecord>;
    readonly bookmarks: StoreOutcome<BookmarkRecord>;
    readonly notes: StoreOutcome<NoteRecord>;
    readonly courseProgress: StoreOutcome<CourseProgressRecord>;
  };
  readonly mergedHistory: readonly ReviewHistoryRecord[];
  readonly newLocalEvents: readonly ReviewHistoryRecord[];
  readonly newRemoteEvents: readonly ReviewHistoryRecord[];
  readonly newLocalDeletions: readonly SyncDeletionRecord[];
  readonly pendingCount: number;
  readonly hasLocalData: boolean;
  /**
   * Local `sync.revision` per `${store}:${id}` at read time, with `-1` for
   * records this run deleted. Used to avoid overwriting a concurrent edit.
   */
  readonly localRevisions: ReadonlyMap<string, number>;
}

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

function isPending(record: StoredRecord): boolean {
  return record.sync?.status !== "synced";
}

function contentOf(record: StoredRecord): Record<string, unknown> {
  const { sync: _sync, id: _id, ...content } = record;
  return content;
}

/**
 * Stable JSON so records that differ only in property insertion order still
 * compare equal. Replayed progress and provider payloads can legitimately
 * serialize the same fields in a different order.
 */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function contentEquals(left: StoredRecord, right: StoredRecord): boolean {
  return canonicalJson(contentOf(left)) === canonicalJson(contentOf(right));
}

function updatedAtOf(record: StoredRecord): string | undefined {
  const value = (record as { readonly updatedAt?: unknown }).updatedAt;
  return typeof value === "string" ? value : undefined;
}

/**
 * A pending local edit avoids a conflict when it is strictly newer than the
 * remote copy, because that is the normal edit-and-upload path. A remote copy
 * that is newer or timestamp-ambiguous is preserved for review instead.
 */
function hasConflict(local: StoredRecord, remote: StoredRecord): boolean {
  if (!isPending(local)) {
    return false;
  }
  if (local.sync?.force === true) {
    return false;
  }
  const localAt = updatedAtOf(local);
  const remoteAt = updatedAtOf(remote);
  if (localAt === undefined || remoteAt === undefined) {
    return true;
  }
  return remoteAt >= localAt;
}

function mergeStore<T extends StoredRecord>(
  store: SyncMutableStore,
  local: readonly T[],
  remote: readonly T[],
  detectedAt: string,
): StoreOutcome<T> {
  const remoteById = new Map(remote.map((record) => [record.id, record]));
  const localIds = new Set(local.map((record) => record.id));
  const upload: T[] = [];
  const pending: T[] = [];
  const downloaded: T[] = [];
  const conflicts: PersistedSyncConflict[] = [];

  for (const record of local) {
    const remoteRecord = remoteById.get(record.id);
    if (remoteRecord === undefined) {
      // The record is absent remotely, so it must be sent even if a backup
      // restore left a stale "synced" flag on it.
      upload.push(record);
      pending.push(record);
      continue;
    }
    if (!contentEquals(record, remoteRecord)) {
      if (hasConflict(record, remoteRecord)) {
        conflicts.push({
          store,
          id: record.id,
          local: record,
          remote: remoteRecord,
          detectedAt,
        });
        upload.push(remoteRecord);
        continue;
      }
      if (!isPending(record)) {
        upload.push(remoteRecord);
        downloaded.push(remoteRecord);
        continue;
      }
      upload.push(record);
      pending.push(record);
      continue;
    }
    upload.push(record);
    if (isPending(record)) {
      pending.push(record);
    }
  }

  for (const record of remote) {
    if (!localIds.has(record.id)) {
      upload.push(record);
      downloaded.push(record);
    }
  }

  return { upload, pending, downloaded, conflicts };
}

function markSynced<T extends StoredRecord>(
  record: T,
  revision: string,
  syncedAt: string,
): T {
  const sync: SyncRecordMetadata = {
    status: "synced",
    revision: record.sync?.revision ?? 0,
    ...(revision === "" ? {} : { remoteRevision: revision }),
    lastSyncedAt: syncedAt,
  };
  return { ...record, sync };
}

function syncedWrites<T extends StoredRecord>(
  outcome: StoreOutcome<T>,
  revision: string,
  syncedAt: string,
): T[] {
  return [...outcome.pending, ...outcome.downloaded].map((record) =>
    markSynced(record, revision, syncedAt),
  );
}

async function readLocal(storage: StorageAdapter): Promise<LocalData> {
  const [
    studySets,
    progress,
    reviewHistory,
    settings,
    bookmarks,
    notes,
    courseProgress,
  ] = await Promise.all([
    storage.getAll("studySets"),
    storage.getAll("progress"),
    storage.getAll("reviewHistory"),
    storage.getAll("settings"),
    storage.getAll("bookmarks"),
    storage.getAll("notes"),
    storage.getAll("courseProgress"),
  ]);
  return {
    studySets,
    progress,
    reviewHistory,
    settings,
    bookmarks,
    notes,
    courseProgress,
  };
}

async function persistState(
  storage: StorageAdapter,
  deviceId: string,
  revision: string,
  syncedAt: string,
  conflicts: readonly PersistedSyncConflict[],
  deletions: readonly SyncDeletionRecord[],
): Promise<void> {
  const existing = await storage.get("syncState", SYNC_STATE_ID);
  const record: SyncStateRecord = {
    id: SYNC_STATE_ID,
    deviceId,
    ...(revision === "" ? {} : { lastRemoteRevision: revision }),
    lastSyncedAt: syncedAt,
    ...(conflicts.length === 0 ? {} : { conflicts }),
    ...(deletions.length === 0 ? {} : { deletions }),
    ...(existing?.preferences === undefined
      ? {}
      : { preferences: existing.preferences }),
    createdAt: existing?.createdAt ?? syncedAt,
    updatedAt: syncedAt,
  };
  await storage.put("syncState", record);
}

function studySetsWithRemote(
  local: readonly StudySetRecord[],
  remote: readonly StudySetRecord[],
): StudySetRecord[] {
  const merged = new Map(local.map((record) => [record.id, record]));
  for (const record of remote) {
    const existing = merged.get(record.id);
    // Replay must use the settings that the record merge will keep. A newer
    // remote edit wins; an older one does not replace the local copy.
    if (existing === undefined || record.updatedAt > existing.updatedAt) {
      merged.set(record.id, record);
    }
  }
  return [...merged.values()];
}

function latestReleases(
  local: readonly ProgressRecord[],
  remote: readonly ProgressRecord[],
): Map<string, string> {
  const releases = new Map<string, string>();
  for (const record of [...local, ...remote]) {
    if (record.releasedAt === undefined) {
      continue;
    }
    const key = `${record.studySetId}\u0000${record.itemId}`;
    const existing = releases.get(key);
    if (existing === undefined || record.releasedAt > existing) {
      releases.set(key, record.releasedAt);
    }
  }
  return releases;
}

function reconcileReplayedProgress(
  local: readonly ProgressRecord[],
  remote: readonly ProgressRecord[],
  replayed: readonly ProgressRecord[],
): ProgressRecord[] {
  const localById = new Map(local.map((record) => [record.id, record]));
  const remoteById = new Map(remote.map((record) => [record.id, record]));
  return replayed.map((record) => {
    const localRecord = localById.get(record.id);
    if (localRecord !== undefined) {
      if (contentEquals(localRecord, record)) {
        return localRecord;
      }
      // Starting a session releases a deferred card without writing a review
      // event. Keep that newer local release instead of replaying it away.
      if (
        localRecord.updatedAt > record.updatedAt &&
        localRecord.deferredNextSession === false &&
        record.deferredNextSession
      ) {
        return localRecord;
      }
    }
    const existing = localRecord ?? remoteById.get(record.id);
    return { ...record, sync: pendingSyncMetadata(existing?.sync) };
  });
}

/**
 * Applies remote tombstones, replays progress, and merges every mutable store
 * against one already-collapsed remote view. The caller decides whether the
 * result becomes one full document or a changes-only segment.
 */
async function prepareRun(
  storage: StorageAdapter,
  remoteData: SyncDocumentData,
  timestamp: string,
): Promise<PreparedRun> {
  const local = await readLocal(storage);
  const localRevisions = new Map<string, number>();
  for (const [store, records] of Object.entries(local) as [
    string,
    readonly StoredRecord[],
  ][]) {
    for (const record of records) {
      localRevisions.set(`${store}:${record.id}`, record.sync?.revision ?? -1);
    }
  }
  const localDeletions = await getSyncDeletions(storage);
  const remoteDeletions = remoteData.deletions ?? [];
  const mergedDeletions = mergeSyncDeletions(localDeletions, remoteDeletions);
  // Apply every tombstone, including expired ones, so a peer's stale record is
  // still removed before the local list is bounded below.
  const applied = applySyncDeletions(local, remoteData, mergedDeletions);
  const deletions = pruneSyncDeletions(mergedDeletions, timestamp);
  const keptDeletionIds = new Set(deletions.map((deletion) => deletion.id));

  for (const removed of applied.removedLocal) {
    await storage.delete(removed.store, removed.id);
    localRevisions.set(`${removed.store}:${removed.id}`, -1);
  }

  const mergedHistory = mergeReviewEvents(
    applied.local.reviewHistory,
    applied.remote.reviewHistory,
  );
  const replayed = replayProgress({
    resets: applied.resets,
    events: mergedHistory,
    studySets: studySetsWithRemote(
      applied.local.studySets,
      applied.remote.studySets,
    ),
    releases: latestReleases(applied.local.progress, applied.remote.progress),
    mode: "all",
  });
  const replayIds = new Set(replayed.map((record) => record.id));
  for (const record of applied.local.progress) {
    if (applied.resets.has(record.studySetId) && !replayIds.has(record.id)) {
      await storage.delete("progress", record.id);
      localRevisions.set(`progress:${record.id}`, -1);
    }
  }
  const resetStudySetIds = new Set(applied.resets.keys());
  const localProgress = [
    ...applied.local.progress.filter(
      (record) =>
        !resetStudySetIds.has(record.studySetId) && !replayIds.has(record.id),
    ),
    ...reconcileReplayedProgress(
      applied.local.progress,
      applied.remote.progress,
      replayed,
    ),
  ];
  const remoteProgress = applied.remote.progress.filter(
    (record) => !resetStudySetIds.has(record.studySetId),
  );

  const outcomes = {
    studySets: mergeStore(
      "studySets",
      applied.local.studySets,
      applied.remote.studySets,
      timestamp,
    ),
    progress: mergeStore("progress", localProgress, remoteProgress, timestamp),
    settings: mergeStore(
      "settings",
      applied.local.settings,
      applied.remote.settings,
      timestamp,
    ),
    bookmarks: mergeStore(
      "bookmarks",
      applied.local.bookmarks,
      applied.remote.bookmarks,
      timestamp,
    ),
    notes: mergeStore(
      "notes",
      applied.local.notes,
      applied.remote.notes,
      timestamp,
    ),
    courseProgress: mergeStore(
      "courseProgress",
      applied.local.courseProgress,
      applied.remote.courseProgress,
      timestamp,
    ),
  };

  const remoteEventIds = new Set(
    applied.remote.reviewHistory.map((event) => event.id),
  );
  const localEventIds = new Set(
    applied.local.reviewHistory.map((event) => event.id),
  );
  const newLocalEvents = applied.local.reviewHistory.filter(
    (event) => !remoteEventIds.has(event.id),
  );
  const newRemoteEvents = applied.remote.reviewHistory.filter(
    (event) => !localEventIds.has(event.id),
  );

  const remoteDeletionById = new Map(
    remoteDeletions.map((deletion) => [deletion.id, deletion]),
  );
  const newLocalDeletions = localDeletions.filter((deletion) => {
    if (!keptDeletionIds.has(deletion.id)) {
      return false;
    }
    const remoteDeletion = remoteDeletionById.get(deletion.id);
    return (
      remoteDeletion === undefined ||
      deletion.deletedAt > remoteDeletion.deletedAt
    );
  });

  const pendingCount = Object.values(outcomes).reduce(
    (total, outcome) => total + outcome.pending.length,
    0,
  );
  const hasLocalData =
    Object.values(local).some((records) => records.length > 0) ||
    localDeletions.length > 0;

  return {
    timestamp,
    deletions,
    outcomes,
    mergedHistory,
    newLocalEvents,
    newRemoteEvents,
    newLocalDeletions,
    pendingCount,
    hasLocalData,
    localRevisions,
  };
}

function fullDocumentData(prepared: PreparedRun): SyncDocumentData {
  return {
    studySets: prepared.outcomes.studySets.upload,
    progress: prepared.outcomes.progress.upload,
    reviewHistory: prepared.mergedHistory,
    settings: prepared.outcomes.settings.upload,
    bookmarks: prepared.outcomes.bookmarks.upload,
    notes: prepared.outcomes.notes.upload,
    courseProgress: prepared.outcomes.courseProgress.upload,
    deletions: prepared.deletions,
  };
}

/** A segment contains only what this run adds to the remote view. */
function changesDocumentData(prepared: PreparedRun): SyncDocumentData {
  return {
    studySets: prepared.outcomes.studySets.pending,
    progress: prepared.outcomes.progress.pending,
    reviewHistory: prepared.newLocalEvents,
    settings: prepared.outcomes.settings.pending,
    bookmarks: prepared.outcomes.bookmarks.pending,
    notes: prepared.outcomes.notes.pending,
    courseProgress: prepared.outcomes.courseProgress.pending,
    deletions: prepared.newLocalDeletions,
  };
}

function documentHasData(data: SyncDocumentData): boolean {
  return (
    data.studySets.length > 0 ||
    data.progress.length > 0 ||
    data.reviewHistory.length > 0 ||
    data.settings.length > 0 ||
    data.bookmarks.length > 0 ||
    data.notes.length > 0 ||
    data.courseProgress.length > 0 ||
    (data.deletions?.length ?? 0) > 0
  );
}

async function applyLocalWrites(
  storage: StorageAdapter,
  prepared: PreparedRun,
  revision: string,
  timestamp: string,
): Promise<void> {
  const studySetWrites = syncedWrites(
    prepared.outcomes.studySets,
    revision,
    timestamp,
  );
  const progressWrites = syncedWrites(
    prepared.outcomes.progress,
    revision,
    timestamp,
  );
  const settingWrites = syncedWrites(
    prepared.outcomes.settings,
    revision,
    timestamp,
  );
  const bookmarkWrites = syncedWrites(
    prepared.outcomes.bookmarks,
    revision,
    timestamp,
  );
  const noteWrites = syncedWrites(prepared.outcomes.notes, revision, timestamp);
  const courseWrites = syncedWrites(
    prepared.outcomes.courseProgress,
    revision,
    timestamp,
  );
  const writes: StorageWriteValues = {
    ...(studySetWrites.length > 0 ? { studySets: studySetWrites } : {}),
    ...(progressWrites.length > 0 ? { progress: progressWrites } : {}),
    ...(settingWrites.length > 0 ? { settings: settingWrites } : {}),
    ...(bookmarkWrites.length > 0 ? { bookmarks: bookmarkWrites } : {}),
    ...(noteWrites.length > 0 ? { notes: noteWrites } : {}),
    ...(courseWrites.length > 0 ? { courseProgress: courseWrites } : {}),
    ...(prepared.newRemoteEvents.length > 0
      ? { reviewHistory: prepared.newRemoteEvents }
      : {}),
  };
  if (Object.keys(writes).length === 0) {
    return;
  }

  // Guard every write against the revision read at the start of the run. A
  // record edited while the upload was in flight keeps its newer local copy and
  // stays pending, so the next run uploads it instead of losing the change.
  const expectedRevisions: Record<string, number> = {};
  for (const [store, records] of Object.entries(writes) as [
    string,
    readonly StoredRecord[],
  ][]) {
    for (const record of records) {
      const key = `${store}:${record.id}`;
      expectedRevisions[key] = prepared.localRevisions.get(key) ?? -1;
    }
  }

  await storage.writeAll(writes, { expectedRevisions });
}

function runResult(prepared: PreparedRun, revision: string): SyncRunResult {
  const conflicts = Object.values(prepared.outcomes).flatMap(
    (outcome) => outcome.conflicts,
  );
  return {
    status: conflicts.length === 0 ? "synced" : "conflict",
    revision,
    uploaded:
      prepared.pendingCount +
      prepared.newLocalEvents.length +
      prepared.newLocalDeletions.length,
    downloaded:
      Object.values(prepared.outcomes).reduce(
        (total, outcome) => total + outcome.downloaded.length,
        0,
      ) + prepared.newRemoteEvents.length,
    conflicts: conflicts.map(({ store, id }) => ({ store, id })),
  };
}

function recordTimestamp(record: StoredRecord): string {
  const value = record as {
    readonly updatedAt?: unknown;
    readonly createdAt?: unknown;
  };
  if (typeof value.updatedAt === "string") {
    return value.updatedAt;
  }
  return typeof value.createdAt === "string" ? value.createdAt : "";
}

/**
 * Segments can contain different versions of the same mutable record. Choose a
 * version deterministically so every device converges, even when timestamps
 * tie: newest timestamp first, then lexicographic content order.
 */
function collapseRemoteRecords<T extends StoredRecord>(
  batches: readonly (readonly T[])[],
): T[] {
  const byId = new Map<string, T>();
  for (const batch of batches) {
    for (const record of batch) {
      const existing = byId.get(record.id);
      if (existing === undefined) {
        byId.set(record.id, record);
        continue;
      }
      const incomingTime = recordTimestamp(record);
      const existingTime = recordTimestamp(existing);
      if (incomingTime > existingTime) {
        byId.set(record.id, record);
        continue;
      }
      if (
        incomingTime === existingTime &&
        canonicalJson(contentOf(record)) > canonicalJson(contentOf(existing))
      ) {
        byId.set(record.id, record);
      }
    }
  }
  return [...byId.values()];
}

interface RemoteObjectData {
  readonly data: SyncDocumentData;
  /** Number of segments that decoded successfully. */
  readonly count: number;
}

async function readObjectData(
  codec: SyncCodec,
  store: SyncObjectStore,
  keys: readonly string[],
): Promise<RemoteObjectData> {
  const segments = await Promise.all(
    keys.map(async (key) => {
      const snapshot = await store.read(key);
      // A concurrent compaction can remove a key between list and read. The
      // replacement snapshot is merged on a later run; local data is untouched.
      if (snapshot === undefined || snapshot.payload.length === 0) {
        return undefined;
      }
      return (await codec.decode(snapshot.payload)).data;
    }),
  );
  const present = segments.filter(
    (segment): segment is SyncDocumentData => segment !== undefined,
  );
  return {
    count: present.length,
    data: {
      studySets: collapseRemoteRecords(
        present.map((segment) => segment.studySets),
      ),
      progress: collapseRemoteRecords(
        present.map((segment) => segment.progress),
      ),
      reviewHistory: mergeReviewEvents(
        [],
        present.flatMap((segment) => segment.reviewHistory),
      ),
      settings: collapseRemoteRecords(
        present.map((segment) => segment.settings),
      ),
      bookmarks: collapseRemoteRecords(
        present.map((segment) => segment.bookmarks),
      ),
      notes: collapseRemoteRecords(present.map((segment) => segment.notes)),
      courseProgress: collapseRemoteRecords(
        present.map((segment) => segment.courseProgress),
      ),
      deletions: mergeSyncDeletions(
        [],
        present.flatMap((segment) => segment.deletions ?? []),
      ),
    },
  };
}

export function createSyncEngine(options: SyncEngineOptions): SyncEngine {
  const now = options.now ?? (() => new Date());

  async function run(
    snapshot: RemoteSyncSnapshot | undefined,
    deviceId: string,
  ): Promise<SyncRunResult> {
    const timestamp = now().toISOString();
    const remoteData =
      snapshot === undefined
        ? emptyData()
        : (await options.codec.decode(snapshot.payload)).data;
    const prepared = await prepareRun(options.storage, remoteData, timestamp);

    const needUpload =
      snapshot === undefined
        ? prepared.hasLocalData
        : prepared.pendingCount > 0 ||
          prepared.newLocalEvents.length > 0 ||
          prepared.newLocalDeletions.length > 0;

    let revision = snapshot?.revision ?? "";
    if (needUpload) {
      const document = createSyncDocument(fullDocumentData(prepared), {
        deviceId,
        now: () => new Date(timestamp),
      });
      const written = await options.provider.write(
        await options.codec.encode(document),
        snapshot === undefined
          ? undefined
          : { expectedRevision: snapshot.revision },
      );
      revision = written.revision;
    }

    await applyLocalWrites(options.storage, prepared, revision, timestamp);
    if (snapshot !== undefined || needUpload) {
      await persistState(
        options.storage,
        deviceId,
        revision,
        timestamp,
        Object.values(prepared.outcomes).flatMap(
          (outcome) => outcome.conflicts,
        ),
        prepared.deletions,
      );
    }

    return runResult(prepared, revision);
  }

  async function writeObject(
    store: SyncObjectStore,
    prefix: "segment" | "snapshot",
    data: SyncDocumentData,
    deviceId: string,
    timestamp: string,
  ): Promise<RemoteSyncSnapshot> {
    const document = createSyncDocument(data, {
      deviceId,
      now: () => new Date(timestamp),
    });
    return store.write(
      createUniqueId(prefix),
      await options.codec.encode(document),
    );
  }

  async function runObjects(
    store: SyncObjectStore,
    deviceId: string,
  ): Promise<SyncRunResult> {
    const timestamp = now().toISOString();
    const keys = await store.list();
    const remoteObjects =
      keys.length > 0
        ? await readObjectData(options.codec, store, keys)
        : undefined;
    // Keys that disappear between list and read, or that hold an empty payload
    // from an interrupted upload, are ignored. Treating such a vault as having
    // no usable objects lets a legacy document (or a full local snapshot)
    // rebuild it instead of silently leaving data unuploaded.
    const objectCount = remoteObjects?.count ?? 0;
    const legacy =
      objectCount === 0 ? await options.provider.read() : undefined;
    const remoteData =
      remoteObjects !== undefined && objectCount > 0
        ? remoteObjects.data
        : legacy === undefined || legacy.payload.length === 0
          ? emptyData()
          : (await options.codec.decode(legacy.payload)).data;
    const prepared = await prepareRun(options.storage, remoteData, timestamp);
    const changes =
      prepared.pendingCount > 0 ||
      prepared.newLocalEvents.length > 0 ||
      prepared.newLocalDeletions.length > 0;
    const firstUpload =
      objectCount === 0 &&
      (prepared.hasLocalData || documentHasData(remoteData));
    const compact = objectCount >= REMOTE_OBJECT_COMPACTION_LIMIT;
    const existing = await options.storage.get("syncState", SYNC_STATE_ID);
    let revision = existing?.lastRemoteRevision ?? "";
    let wrote = false;

    if (compact) {
      // Rewriting one full snapshot bounds read cost. Any segment that another
      // device appends after our list call survives because we delete only the
      // keys we merged.
      const written = await writeObject(
        store,
        "snapshot",
        fullDocumentData(prepared),
        deviceId,
        timestamp,
      );
      revision = written.revision;
      wrote = true;
      for (const key of keys) {
        try {
          await store.remove(key);
        } catch {
          // The new snapshot is already durable. A failed cleanup only leaves a
          // duplicate that the next run merges again.
        }
      }
    } else if (firstUpload) {
      const written = await writeObject(
        store,
        "snapshot",
        fullDocumentData(prepared),
        deviceId,
        timestamp,
      );
      revision = written.revision;
      wrote = true;
    } else if (changes) {
      const written = await writeObject(
        store,
        "segment",
        changesDocumentData(prepared),
        deviceId,
        timestamp,
      );
      revision = written.revision;
      wrote = true;
    }

    await applyLocalWrites(options.storage, prepared, revision, timestamp);
    if (keys.length > 0 || wrote) {
      await persistState(
        options.storage,
        deviceId,
        revision,
        timestamp,
        Object.values(prepared.outcomes).flatMap(
          (outcome) => outcome.conflicts,
        ),
        prepared.deletions,
      );
    }

    return runResult(prepared, revision);
  }

  async function runDocument(deviceId: string): Promise<SyncRunResult> {
    let snapshot = await options.provider.read();
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await run(snapshot, deviceId);
      } catch (error) {
        if (error instanceof SyncProviderConflictError && attempt === 0) {
          snapshot = await options.provider.read();
          continue;
        }
        throw error;
      }
    }
  }

  function objectStoreUnsupported(error: unknown): boolean {
    return (
      error instanceof SyncProviderError &&
      (error.status === 405 || error.status === 501)
    );
  }

  return {
    async synchronize() {
      const deviceId = await getOrCreateDeviceId(options.storage);
      const store = options.provider.objects;
      if (store === undefined) {
        return runDocument(deviceId);
      }
      try {
        return await runObjects(store, deviceId);
      } catch (error) {
        // A WebDAV server without PROPFIND/MKCOL support still works with the
        // original one-document protocol. No local data was cleared.
        if (objectStoreUnsupported(error)) {
          return runDocument(deviceId);
        }
        throw error;
      }
    },
  };
}
