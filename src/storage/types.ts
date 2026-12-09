import type { MediaReference } from "../content/types";
import type { JsonValue } from "../core/json";
import type { StudySettings } from "../study/types";

export { isJsonValue, type JsonValue } from "../core/json";

export const STORE_NAMES = [
  "studySets",
  "progress",
  "reviewHistory",
  "settings",
  "bookmarks",
  "notes",
  "courseProgress",
  "installedPacks",
  "customCollections",
  "customItems",
  "mediaAssets",
] as const;

export type StoreName = (typeof STORE_NAMES)[number];

export interface StoredRecord {
  readonly id: string;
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
  readonly updatedAt: string;
}

export interface ReviewHistoryRecord extends StoredRecord {
  readonly studySetId: string;
  readonly itemId: string;
  readonly reviewedAt: string;
  readonly result: "correct" | "incorrect";
  readonly durationMs?: number;
}

export interface SettingRecord extends StoredRecord {
  readonly value: JsonValue;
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
