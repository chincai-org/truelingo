import type {
  BookmarkRecord,
  CourseProgressRecord,
  NoteRecord,
  ProgressRecord,
  ReviewHistoryRecord,
  SettingRecord,
  StoredRecord,
  StudySetRecord,
  SyncDeletionRecord,
  SyncMutableStoreName,
} from "../storage/types";

/** Mutable stores plus immutable review history (cascaded from study sets). */
export type SyncTrackedStoreName = SyncMutableStoreName | "reviewHistory";

export interface SyncCollections {
  readonly studySets: readonly StudySetRecord[];
  readonly progress: readonly ProgressRecord[];
  readonly reviewHistory: readonly ReviewHistoryRecord[];
  readonly settings: readonly SettingRecord[];
  readonly bookmarks: readonly BookmarkRecord[];
  readonly notes: readonly NoteRecord[];
  readonly courseProgress: readonly CourseProgressRecord[];
}

export interface RemovedLocalRecord {
  readonly store: SyncTrackedStoreName;
  readonly id: string;
}

export interface ApplySyncDeletionsResult {
  readonly local: SyncCollections;
  readonly remote: SyncCollections;
  /** Local records the caller must delete from storage. */
  readonly removedLocal: readonly RemovedLocalRecord[];
  /** Active progress resets by study set ID. */
  readonly resets: ReadonlyMap<string, string>;
}

interface DeletionIndex {
  readonly records: ReadonlyMap<
    SyncTrackedStoreName,
    ReadonlyMap<string, string>
  >;
  readonly studySets: ReadonlyMap<string, string>;
  readonly resets: ReadonlyMap<string, string>;
}

function isTrackedStore(value: string): value is SyncTrackedStoreName {
  return (
    value === "studySets" ||
    value === "progress" ||
    value === "reviewHistory" ||
    value === "settings" ||
    value === "bookmarks" ||
    value === "notes" ||
    value === "courseProgress"
  );
}

function indexDeletions(
  deletions: readonly SyncDeletionRecord[],
): DeletionIndex {
  const records = new Map<SyncTrackedStoreName, Map<string, string>>();
  const studySets = new Map<string, string>();
  const resets = new Map<string, string>();

  for (const deletion of deletions) {
    if (!isTrackedStore(deletion.store)) {
      continue;
    }
    if (deletion.kind === "reset") {
      if (deletion.store !== "progress") {
        continue;
      }
      const existing = resets.get(deletion.targetId);
      if (existing === undefined || deletion.deletedAt > existing) {
        resets.set(deletion.targetId, deletion.deletedAt);
      }
      continue;
    }

    let store = records.get(deletion.store);
    if (store === undefined) {
      store = new Map<string, string>();
      records.set(deletion.store, store);
    }
    const existing = store.get(deletion.targetId);
    if (existing === undefined || deletion.deletedAt > existing) {
      store.set(deletion.targetId, deletion.deletedAt);
      if (deletion.store === "studySets") {
        studySets.set(deletion.targetId, deletion.deletedAt);
      }
    }
  }

  return { records, studySets, resets };
}

/** Union by ID; a later tombstone of the same target wins. */
export function mergeSyncDeletions(
  local: readonly SyncDeletionRecord[],
  remote: readonly SyncDeletionRecord[],
): readonly SyncDeletionRecord[] {
  const merged = new Map<string, SyncDeletionRecord>();
  for (const deletion of [...local, ...remote]) {
    const existing = merged.get(deletion.id);
    if (existing === undefined || deletion.deletedAt > existing.deletedAt) {
      merged.set(deletion.id, deletion);
    }
  }
  return [...merged.values()].sort((left, right) => {
    const byTime = left.deletedAt.localeCompare(right.deletedAt);
    return byTime === 0 ? left.id.localeCompare(right.id) : byTime;
  });
}

function recordTimestamp(record: StoredRecord): string | undefined {
  const value = record as {
    readonly updatedAt?: unknown;
    readonly createdAt?: unknown;
  };
  if (typeof value.updatedAt === "string") {
    return value.updatedAt;
  }
  return typeof value.createdAt === "string" ? value.createdAt : undefined;
}

function deletedAtOrBefore(record: StoredRecord, deletedAt: string): boolean {
  const timestamp = recordTimestamp(record);
  return timestamp !== undefined && timestamp <= deletedAt;
}

function deletedReviewEvent(
  event: ReviewHistoryRecord,
  deletedAt: string,
): boolean {
  return event.reviewedAt <= deletedAt;
}

function partition<T>(
  records: readonly T[],
  deleted: (record: T) => boolean,
): { readonly kept: T[]; readonly removed: T[] } {
  const kept: T[] = [];
  const removed: T[] = [];
  for (const record of records) {
    (deleted(record) ? removed : kept).push(record);
  }
  return { kept, removed };
}

function collectRemoved(
  store: SyncTrackedStoreName,
  removed: readonly StoredRecord[],
  removedLocal: RemovedLocalRecord[],
): void {
  for (const record of removed) {
    removedLocal.push({ store, id: record.id });
  }
}

/**
 * Applies merged tombstones to both sides before the record merge. A study-set
 * deletion cascades to its progress and review history. A reset only removes
 * progress written before the reset, so new reviews after a reset survive.
 */
export function applySyncDeletions(
  local: SyncCollections,
  remote: SyncCollections,
  deletions: readonly SyncDeletionRecord[],
): ApplySyncDeletionsResult {
  const index = indexDeletions(deletions);
  const removedLocal: RemovedLocalRecord[] = [];

  const ownDeletion = (
    store: SyncTrackedStoreName,
    record: StoredRecord,
  ): string | undefined => index.records.get(store)?.get(record.id);

  function filterStore<T extends StoredRecord>(
    store: SyncTrackedStoreName,
    sides: readonly [readonly T[], readonly T[]],
    isDeleted: (record: T) => boolean,
  ): [readonly T[], readonly T[]] {
    const localResult = partition(sides[0], isDeleted);
    collectRemoved(store, localResult.removed, removedLocal);
    const remoteResult = partition(sides[1], isDeleted);
    return [localResult.kept, remoteResult.kept];
  }

  const [localSets, remoteSets] = filterStore(
    "studySets",
    [local.studySets, remote.studySets],
    (record) => {
      const deletedAt = ownDeletion("studySets", record);
      return deletedAt !== undefined && deletedAtOrBefore(record, deletedAt);
    },
  );

  const [localProgress, remoteProgress] = filterStore(
    "progress",
    [local.progress, remote.progress],
    (record) => {
      const own = ownDeletion("progress", record);
      if (own !== undefined && deletedAtOrBefore(record, own)) {
        return true;
      }
      // A deleted study set has no meaningful progress, regardless of when a
      // confused peer last touched it.
      if (index.studySets.has(record.studySetId)) {
        return true;
      }
      const resetAt = index.resets.get(record.studySetId);
      return resetAt !== undefined && deletedAtOrBefore(record, resetAt);
    },
  );

  const [localHistory, remoteHistory] = filterStore(
    "reviewHistory",
    [local.reviewHistory, remote.reviewHistory],
    (record) => {
      const own = ownDeletion("reviewHistory", record);
      if (own !== undefined && deletedReviewEvent(record, own)) {
        return true;
      }
      const setDeletedAt = index.studySets.get(record.studySetId);
      return (
        setDeletedAt !== undefined && deletedReviewEvent(record, setDeletedAt)
      );
    },
  );

  const [localSettings, remoteSettings] = filterStore(
    "settings",
    [local.settings, remote.settings],
    (record) => {
      const deletedAt = ownDeletion("settings", record);
      return deletedAt !== undefined && deletedAtOrBefore(record, deletedAt);
    },
  );

  const [localBookmarks, remoteBookmarks] = filterStore(
    "bookmarks",
    [local.bookmarks, remote.bookmarks],
    (record) => {
      const deletedAt = ownDeletion("bookmarks", record);
      return deletedAt !== undefined && deletedAtOrBefore(record, deletedAt);
    },
  );

  const [localNotes, remoteNotes] = filterStore(
    "notes",
    [local.notes, remote.notes],
    (record) => {
      const deletedAt = ownDeletion("notes", record);
      return deletedAt !== undefined && deletedAtOrBefore(record, deletedAt);
    },
  );

  const [localCourses, remoteCourses] = filterStore(
    "courseProgress",
    [local.courseProgress, remote.courseProgress],
    (record) => {
      const deletedAt = ownDeletion("courseProgress", record);
      return deletedAt !== undefined && deletedAtOrBefore(record, deletedAt);
    },
  );

  const survivingResets = new Map<string, string>();
  for (const [studySetId, resetAt] of index.resets) {
    if (!index.studySets.has(studySetId)) {
      survivingResets.set(studySetId, resetAt);
    }
  }

  return {
    local: {
      studySets: localSets,
      progress: localProgress,
      reviewHistory: localHistory,
      settings: localSettings,
      bookmarks: localBookmarks,
      notes: localNotes,
      courseProgress: localCourses,
    },
    remote: {
      studySets: remoteSets,
      progress: remoteProgress,
      reviewHistory: remoteHistory,
      settings: remoteSettings,
      bookmarks: remoteBookmarks,
      notes: remoteNotes,
      courseProgress: remoteCourses,
    },
    removedLocal,
    resets: survivingResets,
  };
}
