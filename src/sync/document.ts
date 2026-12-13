import type {
  BookmarkRecord,
  CourseProgressRecord,
  NoteRecord,
  ProgressRecord,
  ReviewHistoryRecord,
  SettingRecord,
  StudySetRecord,
  SyncDeletionRecord,
} from "../storage/types";

/**
 * Version 2 adds propagated deletions. Version 1 documents are still accepted
 * and are treated as having no deletions.
 */
export const SYNC_DOCUMENT_VERSION = 2;
const SUPPORTED_DOCUMENT_VERSIONS: readonly number[] = [1, 2];

/** Stores that travel in a remote synchronization document. */
export interface SyncDocumentData {
  readonly studySets: readonly StudySetRecord[];
  readonly progress: readonly ProgressRecord[];
  readonly reviewHistory: readonly ReviewHistoryRecord[];
  readonly settings: readonly SettingRecord[];
  readonly bookmarks: readonly BookmarkRecord[];
  readonly notes: readonly NoteRecord[];
  readonly courseProgress: readonly CourseProgressRecord[];
  /** Tombstones merged with the records above before they are applied. */
  readonly deletions?: readonly SyncDeletionRecord[];
}

export interface SyncDocument {
  readonly version: number;
  readonly deviceId: string;
  readonly generatedAt: string;
  readonly data: SyncDocumentData;
}

export interface CreateSyncDocumentOptions {
  readonly deviceId: string;
  readonly now?: () => Date;
}

export class SyncDocumentError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "SyncDocumentError";
  }
}

const DOCUMENT_STORES = [
  "studySets",
  "progress",
  "reviewHistory",
  "settings",
  "bookmarks",
  "notes",
  "courseProgress",
] as const satisfies readonly (keyof SyncDocumentData)[];

function requireString(record: Record<string, unknown>, field: string): string {
  const value = record[field];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new SyncDocumentError(
      `Synchronization document ${field} is invalid.`,
    );
  }
  return value;
}

export function createSyncDocument(
  data: SyncDocumentData,
  options: CreateSyncDocumentOptions,
): SyncDocument {
  return {
    version: SYNC_DOCUMENT_VERSION,
    deviceId: options.deviceId,
    generatedAt: (options.now?.() ?? new Date()).toISOString(),
    data,
  };
}

/**
 * Structural validation only. Record-level validation and merge rules belong to
 * the synchronization engine, which can report conflicts per store.
 */
export function parseSyncDocument(value: unknown): SyncDocument {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new SyncDocumentError("Synchronization document must be an object.");
  }
  const record = value as Record<string, unknown>;
  if (
    typeof record.version !== "number" ||
    !SUPPORTED_DOCUMENT_VERSIONS.includes(record.version)
  ) {
    throw new SyncDocumentError(
      `Unsupported synchronization document version: ${String(record.version)}.`,
    );
  }
  const data = record.data;
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new SyncDocumentError("Synchronization document data is invalid.");
  }
  const dataRecord = data as Record<string, unknown>;
  for (const store of DOCUMENT_STORES) {
    if (!Array.isArray(dataRecord[store])) {
      throw new SyncDocumentError(
        `Synchronization document data.${store} must be an array.`,
      );
    }
  }
  const deletions = dataRecord.deletions;
  if (deletions !== undefined) {
    if (!Array.isArray(deletions)) {
      throw new SyncDocumentError(
        "Synchronization document data.deletions must be an array.",
      );
    }
    for (const [index, entry] of deletions.entries()) {
      if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
        throw new SyncDocumentError(
          `Synchronization document data.deletions[${index}] is invalid.`,
        );
      }
      const deletion = entry as Record<string, unknown>;
      if (
        typeof deletion.id !== "string" ||
        (deletion.kind !== "record" && deletion.kind !== "reset") ||
        typeof deletion.store !== "string" ||
        typeof deletion.targetId !== "string" ||
        typeof deletion.deletedAt !== "string" ||
        typeof deletion.deviceId !== "string"
      ) {
        throw new SyncDocumentError(
          `Synchronization document data.deletions[${index}] is invalid.`,
        );
      }
    }
  }
  return {
    version: record.version,
    deviceId: requireString(record, "deviceId"),
    generatedAt: requireString(record, "generatedAt"),
    data: data as unknown as SyncDocumentData,
  };
}
