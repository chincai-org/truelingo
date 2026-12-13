import type { MediaReference } from "../content/types";
import type { JsonValue } from "../core/json";
import type { StudySettings } from "../study/types";

export { isJsonValue, type JsonValue } from "../core/json";

export const STORE_NAMES = [
  "studySets",
  "progress",
  "reviewHistory",
  "settings",
  "syncState",
  "bookmarks",
  "notes",
  "courseProgress",
  "installedPacks",
  "customCollections",
  "customItems",
  "mediaAssets",
] as const;

export type StoreName = (typeof STORE_NAMES)[number];

export type SyncStatus = "pending" | "synced";

/**
 * Synchronization bookkeeping for mutable records. A missing value is treated
 * as pending, so records written before synchronization existed need no
 * schedule changes. `revision` is a local monotonic counter used to detect
 * conflicting writes; `remoteRevision` is the provider revision last observed.
 */
export interface SyncRecordMetadata {
  readonly status: SyncStatus;
  readonly revision: number;
  readonly remoteRevision?: string;
  readonly lastSyncedAt?: string;
  /**
   * Local-only conflict resolution intent. The record uploads even if the
   * remote copy is newer; backups intentionally drop this flag.
   */
  readonly force?: boolean;
}

export interface StoredRecord {
  readonly id: string;
  readonly sync?: SyncRecordMetadata;
}

export interface StudySetRecord extends StoredRecord {
  readonly name: string;
  readonly collectionIds: readonly string[];
  readonly settings: StudySettings;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ProgressRecord extends StoredRecord {
  readonly studySetId: string;
  readonly itemId: string;
  readonly status: "correct" | "incorrect";
  readonly dueAt: string | null;
  readonly intervalDays: number;
  readonly easeFactor: number;
  readonly repetitions: number;
  readonly lapses: number;
  readonly deferredNextSession: boolean;
  readonly lastReviewedAt: string | null;
  /** Last session start that released a deferred card; replay evidence. */
  readonly releasedAt?: string;
  readonly updatedAt: string;
}

/**
 * Review events are immutable. The record ID is the globally unique event ID.
 * Device and scheduling provenance make merging and historical analysis
 * deterministic without replaying the scheduler.
 */
export interface ReviewHistoryRecord extends StoredRecord {
  readonly studySetId: string;
  readonly itemId: string;
  readonly reviewedAt: string;
  readonly result: "correct" | "incorrect";
  readonly deviceId: string;
  readonly schedulingAlgorithm: string;
  readonly schedulingVersion: number;
  /** Scheduling settings in effect at review time; required for replay. */
  readonly settings?: StudySettings;
  readonly durationMs?: number;
}

export interface SettingRecord extends StoredRecord {
  readonly value: JsonValue;
  readonly updatedAt: string;
}

/** Mutable stores that participate in record-level synchronization. */
export type SyncMutableStoreName =
  | "studySets"
  | "progress"
  | "settings"
  | "bookmarks"
  | "notes"
  | "courseProgress";

/**
 * A same-ID record changed on two devices. Both versions are kept locally so a
 * later review screen can show them; this data never leaves the device.
 */
export interface PersistedSyncConflict {
  readonly store: SyncMutableStoreName;
  readonly id: string;
  readonly local: StoredRecord;
  readonly remote: StoredRecord;
  readonly detectedAt: string;
}

/** Locally stored synchronization preferences. Never uploaded or backed up. */
export interface SyncPreferences {
  readonly enabled: boolean;
  readonly auto: boolean;
}

/**
 * A propagated deletion or completion reset. Tombstones are stored in the
 * install record and travel in the encrypted synchronization document so a
 * peer cannot reintroduce data this device removed.
 *
 * `record` removes one record. `reset` clears all SRS progress for one study
 * set while keeping its immutable review history.
 */
export interface SyncDeletionRecord {
  readonly id: string;
  readonly kind: "record" | "reset";
  readonly store: SyncMutableStoreName | "reviewHistory";
  readonly targetId: string;
  readonly deletedAt: string;
  readonly deviceId: string;
}

/** One record per install. It is intentionally excluded from user backups. */
export interface SyncStateRecord extends StoredRecord {
  readonly deviceId: string;
  readonly lastRemoteRevision?: string;
  readonly lastSyncedAt?: string;
  readonly conflicts?: readonly PersistedSyncConflict[];
  readonly preferences?: SyncPreferences;
  readonly deletions?: readonly SyncDeletionRecord[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface BookmarkRecord extends StoredRecord {
  readonly itemId: string;
  readonly collectionId?: string;
  readonly createdAt: string;
}

export interface NoteRecord extends StoredRecord {
  readonly itemId: string;
  readonly text: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CourseLessonCompletion {
  readonly lessonId: string;
  readonly completedAt: string;
}

/**
 * Course progression is deliberately separate from SRS progress. The record ID
 * is the course ID, and completing a lesson never writes a progress record.
 */
export interface CourseProgressRecord extends StoredRecord {
  readonly courseId: string;
  readonly completedLessons: readonly CourseLessonCompletion[];
  readonly updatedAt: string;
}

export interface InstalledPackRecord extends StoredRecord {
  readonly name: string;
  readonly version: string;
  readonly installedAt: string;
  readonly updatedAt: string;
  readonly description?: string;
  readonly author?: string;
  readonly license?: string;
  readonly licenseText?: string;
  readonly attribution?: string;
  readonly languageIds?: readonly string[];
  readonly collectionIds?: readonly string[];
  readonly formatVersion?: number;
}

export interface CustomCollectionRecord extends StoredRecord {
  readonly name: string;
  readonly languageId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly category?: string;
  readonly description?: string;
  readonly version?: string;
  readonly source?: "imported";
  readonly attribution?: string;
  readonly license?: string;
  readonly metadata?: JsonValue;
  readonly enabled?: boolean;
  readonly packId?: string;
}

export interface CustomItemRecord extends StoredRecord {
  readonly collectionId: string;
  readonly languageId: string;
  readonly type: string;
  readonly data: JsonValue;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly tags?: readonly string[];
  readonly level?: string;
  readonly difficulty?: number;
  readonly source?: string;
  readonly relatedItemIds?: readonly string[];
  readonly media?: readonly MediaReference[];
}

export interface MediaAssetRecord extends StoredRecord {
  readonly packId?: string;
  readonly collectionId?: string;
  readonly path?: string;
  readonly kind?: MediaReference["kind"];
  readonly mimeType: string;
  /** Set when `blob` holds gzip-compressed bytes instead of the original. */
  readonly compression?: "gzip";
  readonly blob: Blob;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StoreRecordMap {
  readonly studySets: StudySetRecord;
  readonly progress: ProgressRecord;
  readonly reviewHistory: ReviewHistoryRecord;
  readonly settings: SettingRecord;
  readonly syncState: SyncStateRecord;
  readonly bookmarks: BookmarkRecord;
  readonly notes: NoteRecord;
  readonly courseProgress: CourseProgressRecord;
  readonly installedPacks: InstalledPackRecord;
  readonly customCollections: CustomCollectionRecord;
  readonly customItems: CustomItemRecord;
  readonly mediaAssets: MediaAssetRecord;
}

export type AnyStoredRecord = StoreRecordMap[StoreName];

export type StorageMode = "indexeddb" | "memory";

export interface StorageCapability {
  readonly mode: StorageMode;
  readonly persistent: boolean;
  readonly detail: string;
  readonly error?: string;
}

export interface StorageInitialization {
  readonly adapter: StorageAdapter;
  readonly capability: StorageCapability;
}

export interface StorageWriteOptions {
  readonly replace?: boolean;
  /**
   * Per-record optimistic concurrency guard keyed by `${store}:${id}`. A record
   * is written only when the stored record's `sync.revision` still matches the
   * expected value; an absent record is treated as revision -1. Records keyed
   * here that changed since the caller read them are skipped rather than
   * overwriting a concurrent edit.
   */
  readonly expectedRevisions?: Readonly<Record<string, number>>;
}

export type StorageWriteValues = {
  readonly [K in StoreName]?: readonly StoreRecordMap[K][];
};

export interface StorageAdapter {
  readonly mode: StorageMode;
  readonly persistent: boolean;

  initialize(): Promise<void>;
  close(): void;

  get<K extends StoreName>(
    store: K,
    key: string,
  ): Promise<StoreRecordMap[K] | undefined>;

  put<K extends StoreName>(store: K, value: StoreRecordMap[K]): Promise<void>;

  delete(store: StoreName, key: string): Promise<void>;

  getAll<K extends StoreName>(store: K): Promise<StoreRecordMap[K][]>;

  clear(store: StoreName): Promise<void>;

  count(store: StoreName): Promise<number>;

  writeAll(
    values: StorageWriteValues,
    options?: StorageWriteOptions,
  ): Promise<void>;
}

export function isStoreName(value: string): value is StoreName {
  return (STORE_NAMES as readonly string[]).includes(value);
}

export function assertStoredRecord(
  value: unknown,
): asserts value is StoredRecord {
  if (typeof value !== "object" || value === null) {
    throw new TypeError("A stored record must be an object.");
  }

  const id = (value as { readonly id?: unknown }).id;
  if (typeof id !== "string" || id.trim().length === 0) {
    throw new TypeError("A stored record must have a non-empty string ID.");
  }
}
