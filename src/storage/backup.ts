import { normalizeStudySettings } from "../study/settings";
import {
  LEGACY_DEVICE_ID,
  LEGACY_SCHEDULING_ALGORITHM,
  LEGACY_SCHEDULING_VERSION,
  pendingSyncMetadata,
} from "./sync";
import {
  type AnyStoredRecord,
  type BookmarkRecord,
  type CourseProgressRecord,
  type CustomCollectionRecord,
  type CustomItemRecord,
  type InstalledPackRecord,
  isJsonValue,
  type JsonValue,
  type MediaAssetRecord,
  type NoteRecord,
  type ProgressRecord,
  type ReviewHistoryRecord,
  type SettingRecord,
  type StorageAdapter,
  type StorageWriteValues,
  type StoreName,
  type StoreRecordMap,
  type StudySetRecord,
  type SyncRecordMetadata,
  type SyncStateRecord,
} from "./types";

export const BACKUP_FORMAT = "truelingo-backup";

/**
 * Backup schema version is independent from the IndexedDB version. Bumping the
 * database version must not invalidate every existing backup file.
 */
export const BACKUP_SCHEMA_VERSION = 1;
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;

export const BACKUP_STORE_NAMES = [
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
] as const;

export type BackupStoreName = (typeof BACKUP_STORE_NAMES)[number];

export type BackupData = {
  readonly [K in BackupStoreName]: readonly StoreRecordMap[K][];
};

export interface BackupFile {
  readonly format: typeof BACKUP_FORMAT;
  readonly schemaVersion: number;
  readonly appVersion: string;
  readonly exportedAt: string;
  readonly data: BackupData;
}

export type BackupImportMode = "merge" | "replace";

export interface BackupImportOptions {
  readonly mode: BackupImportMode;
  readonly confirmReplace?: boolean;
}

export interface BackupImportStoreSummary {
  readonly imported: number;
  readonly skipped: number;
}

export interface BackupImportSummary {
  readonly mode: BackupImportMode;
  readonly imported: number;
  readonly skipped: number;
  readonly total: number;
  readonly stores: Readonly<Record<BackupStoreName, BackupImportStoreSummary>>;
}

export class BackupValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "BackupValidationError";
  }
}

function invalid(message: string): never {
  throw new BackupValidationError(message);
}

function asObject(value: unknown, context: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return invalid(`${context} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function requireString(
  record: Record<string, unknown>,
  field: string,
  context: string,
): string {
  const value = record[field];
  if (typeof value !== "string" || value.trim().length === 0) {
    return invalid(`${context}.${field} must be a non-empty string.`);
  }
  return value;
}

function requireDateString(
  record: Record<string, unknown>,
  field: string,
  context: string,
): string {
  const value = requireString(record, field, context);
  if (Number.isNaN(Date.parse(value))) {
    return invalid(`${context}.${field} must be a valid date string.`);
  }
  return value;
}

function requireNumber(
  record: Record<string, unknown>,
  field: string,
  context: string,
): number {
  const value = record[field];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return invalid(`${context}.${field} must be a finite number.`);
  }
  return value;
}

function requireNonNegativeNumber(
  record: Record<string, unknown>,
  field: string,
  context: string,
): number {
  const value = requireNumber(record, field, context);
  if (value < 0) {
    return invalid(
      `${context}.${field} must be greater than or equal to zero.`,
    );
  }
  return value;
}

function requireInteger(
  record: Record<string, unknown>,
  field: string,
  context: string,
): number {
  const value = requireNonNegativeNumber(record, field, context);
  if (!Number.isInteger(value)) {
    return invalid(`${context}.${field} must be an integer.`);
  }
  return value;
}

function requireNullableDate(
  record: Record<string, unknown>,
  field: string,
  context: string,
): string | null {
  const value = record[field];
  if (value === null) {
    return null;
  }
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    return invalid(`${context}.${field} must be null or a valid date string.`);
  }
  return value;
}

function optionalString(
  record: Record<string, unknown>,
  field: string,
  context: string,
): string | undefined {
  const value = record[field];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    return invalid(
      `${context}.${field} must be a non-empty string when provided.`,
    );
  }
  return value;
}

function optionalStringArray(
  record: Record<string, unknown>,
  field: string,
  context: string,
): string[] {
  const value = record[field];
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    return invalid(`${context}.${field} must be an array of strings.`);
  }

  const seen = new Set<string>();
  return value.map((entry, index) => {
    if (typeof entry !== "string" || entry.trim().length === 0) {
      return invalid(
        `${context}.${field}[${index}] must be a non-empty string.`,
      );
    }
    if (seen.has(entry)) {
      return invalid(`${context}.${field} contains duplicate "${entry}".`);
    }
    seen.add(entry);
    return entry;
  });
}

function optionalJson(
  record: Record<string, unknown>,
  field: string,
  context: string,
): JsonValue | undefined {
  const value = record[field];
  if (value === undefined) {
    return undefined;
  }
  if (!isJsonValue(value)) {
    return invalid(`${context}.${field} must be a JSON-compatible value.`);
  }
  return value;
}

function optionalBoolean(
  record: Record<string, unknown>,
  field: string,
  context: string,
): boolean | undefined {
  const value = record[field];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "boolean") {
    return invalid(`${context}.${field} must be a boolean.`);
  }
  return value;
}

function optionalSyncMetadata(
  record: Record<string, unknown>,
  context: string,
): SyncRecordMetadata | undefined {
  const value = record.sync;
  if (value === undefined) {
    return undefined;
  }
  const sync = asObject(value, `${context}.sync`);
  const status = sync.status;
  if (status !== "pending" && status !== "synced") {
    return invalid(`${context}.sync.status must be "pending" or "synced".`);
  }
  const revision = requireInteger(sync, "revision", `${context}.sync`);
  const remoteRevision = optionalString(
    sync,
    "remoteRevision",
    `${context}.sync`,
  );
  const lastSyncedAt =
    sync.lastSyncedAt === undefined
      ? undefined
      : requireDateString(sync, "lastSyncedAt", `${context}.sync`);
  return {
    status,
    revision,
    ...(remoteRevision === undefined ? {} : { remoteRevision }),
    ...(lastSyncedAt === undefined ? {} : { lastSyncedAt }),
  };
}

function optionalMedia(
  record: Record<string, unknown>,
  field: string,
  context: string,
):
  | readonly {
      readonly path: string;
      readonly kind: "audio" | "image" | "video" | "other";
      readonly mimeType?: string;
      readonly alt?: string;
    }[]
  | undefined {
  const value = record[field];
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    return invalid(`${context}.${field} must be an array.`);
  }
  return value.map((entry, index) => {
    const mediaContext = `${context}.${field}[${index}]`;
    const media = asObject(entry, mediaContext);
    const kind = media.kind;
    if (
      kind !== "audio" &&
      kind !== "image" &&
      kind !== "video" &&
      kind !== "other"
    ) {
      return invalid(
        `${mediaContext}.kind must be "audio", "image", "video", or "other".`,
      );
    }
    const mimeType = optionalString(media, "mimeType", mediaContext);
    const alt = optionalString(media, "alt", mediaContext);
    return {
      path: requireString(media, "path", mediaContext),
      kind,
      ...(mimeType === undefined ? {} : { mimeType }),
      ...(alt === undefined ? {} : { alt }),
    };
  });
}

function parseStudySet(value: unknown, context: string): StudySetRecord {
  const record = asObject(value, context);
  return {
    id: requireString(record, "id", context),
    name: requireString(record, "name", context),
    collectionIds: optionalStringArray(record, "collectionIds", context),
    settings: normalizeStudySettings(record.settings),
    createdAt: requireDateString(record, "createdAt", context),
    updatedAt: requireDateString(record, "updatedAt", context),
  };
}

function parseProgress(value: unknown, context: string): ProgressRecord {
  const record = asObject(value, context);
  const status = record.status;
  if (status !== "correct" && status !== "incorrect") {
    return invalid(`${context}.status must be "correct" or "incorrect".`);
  }
  const releasedAt =
    record.releasedAt === undefined
      ? undefined
      : requireDateString(record, "releasedAt", context);
  return {
    id: requireString(record, "id", context),
    studySetId: requireString(record, "studySetId", context),
    itemId: requireString(record, "itemId", context),
    status,
    dueAt: requireNullableDate(record, "dueAt", context),
    intervalDays: requireNonNegativeNumber(record, "intervalDays", context),
    easeFactor: requireNonNegativeNumber(record, "easeFactor", context),
    repetitions: requireInteger(record, "repetitions", context),
    lapses: requireInteger(record, "lapses", context),
    deferredNextSession: record.deferredNextSession === true,
    lastReviewedAt: requireNullableDate(record, "lastReviewedAt", context),
    ...(releasedAt === undefined ? {} : { releasedAt }),
    updatedAt: requireDateString(record, "updatedAt", context),
  };
}

function parseReviewHistory(
  value: unknown,
  context: string,
): ReviewHistoryRecord {
  const record = asObject(value, context);
  const result = record.result;
  if (result !== "correct" && result !== "incorrect") {
    return invalid(`${context}.result must be "correct" or "incorrect".`);
  }

  const base: ReviewHistoryRecord = {
    id: requireString(record, "id", context),
    studySetId: requireString(record, "studySetId", context),
    itemId: requireString(record, "itemId", context),
    reviewedAt: requireDateString(record, "reviewedAt", context),
    result,
    deviceId: optionalString(record, "deviceId", context) ?? LEGACY_DEVICE_ID,
    schedulingAlgorithm:
      optionalString(record, "schedulingAlgorithm", context) ??
      LEGACY_SCHEDULING_ALGORITHM,
    schedulingVersion:
      record.schedulingVersion === undefined
        ? LEGACY_SCHEDULING_VERSION
        : requireInteger(record, "schedulingVersion", context),
    ...(record.settings === undefined
      ? {}
      : { settings: normalizeStudySettings(record.settings) }),
  };

  if (record.durationMs === undefined) {
    return base;
  }

  return {
    ...base,
    durationMs: requireNonNegativeNumber(record, "durationMs", context),
  };
}

function parseSetting(value: unknown, context: string): SettingRecord {
  const record = asObject(value, context);
  if (!("value" in record)) {
    return invalid(`${context}.value is required.`);
  }
  if (!isJsonValue(record.value)) {
    return invalid(`${context}.value must be a JSON-compatible value.`);
  }
  return {
    id: requireString(record, "id", context),
    value: record.value,
    updatedAt: requireDateString(record, "updatedAt", context),
  };
}

function parseSyncState(value: unknown, context: string): SyncStateRecord {
  const record = asObject(value, context);
  return {
    id: requireString(record, "id", context),
    deviceId: requireString(record, "deviceId", context),
    createdAt: requireDateString(record, "createdAt", context),
    updatedAt: requireDateString(record, "updatedAt", context),
  };
}

function parseBookmark(value: unknown, context: string): BookmarkRecord {
  const record = asObject(value, context);
  const collectionId = optionalString(record, "collectionId", context);
  return {
    id: requireString(record, "id", context),
    itemId: requireString(record, "itemId", context),
    ...(collectionId === undefined ? {} : { collectionId }),
    createdAt: requireDateString(record, "createdAt", context),
  };
}

function parseNote(value: unknown, context: string): NoteRecord {
  const record = asObject(value, context);
  const text = record.text;
  if (typeof text !== "string") {
    return invalid(`${context}.text must be a string.`);
  }
  return {
    id: requireString(record, "id", context),
    itemId: requireString(record, "itemId", context),
    text,
    createdAt: requireDateString(record, "createdAt", context),
    updatedAt: requireDateString(record, "updatedAt", context),
  };
}

function parseCourseProgress(
  value: unknown,
  context: string,
): CourseProgressRecord {
  const record = asObject(value, context);
  const rawLessons = record.completedLessons;
  if (!Array.isArray(rawLessons)) {
    return invalid(`${context}.completedLessons must be an array.`);
  }

  const seen = new Set<string>();
  const completedLessons = rawLessons.map((entry, index) => {
    const lessonContext = `${context}.completedLessons[${index}]`;
    const lesson = asObject(entry, lessonContext);
    const lessonId = requireString(lesson, "lessonId", lessonContext);
    if (seen.has(lessonId)) {
      return invalid(`${lessonContext}.lessonId "${lessonId}" is duplicated.`);
    }
    seen.add(lessonId);
    return {
      lessonId,
      completedAt: requireDateString(lesson, "completedAt", lessonContext),
    };
  });

  return {
    id: requireString(record, "id", context),
    courseId: requireString(record, "courseId", context),
    completedLessons,
    updatedAt: requireDateString(record, "updatedAt", context),
  };
}

function parseInstalledPack(
  value: unknown,
  context: string,
): InstalledPackRecord {
  const record = asObject(value, context);
  const description = optionalString(record, "description", context);
  const author = optionalString(record, "author", context);
  const license = optionalString(record, "license", context);
  const licenseText = optionalString(record, "licenseText", context);
  const attribution = optionalString(record, "attribution", context);
  const languageIds =
    record.languageIds === undefined
      ? undefined
      : optionalStringArray(record, "languageIds", context);
  const collectionIds =
    record.collectionIds === undefined
      ? undefined
      : optionalStringArray(record, "collectionIds", context);
  const formatVersion =
    record.formatVersion === undefined
      ? undefined
      : requireInteger(record, "formatVersion", context);
  return {
    id: requireString(record, "id", context),
    name: requireString(record, "name", context),
    version: requireString(record, "version", context),
    installedAt: requireDateString(record, "installedAt", context),
    updatedAt: requireDateString(record, "updatedAt", context),
    ...(description === undefined ? {} : { description }),
    ...(author === undefined ? {} : { author }),
    ...(license === undefined ? {} : { license }),
    ...(licenseText === undefined ? {} : { licenseText }),
    ...(attribution === undefined ? {} : { attribution }),
    ...(languageIds === undefined ? {} : { languageIds }),
    ...(collectionIds === undefined ? {} : { collectionIds }),
    ...(formatVersion === undefined ? {} : { formatVersion }),
  };
}

function parseCustomCollection(
  value: unknown,
  context: string,
): CustomCollectionRecord {
  const record = asObject(value, context);
  const category = optionalString(record, "category", context);
  const description = optionalString(record, "description", context);
  const version = optionalString(record, "version", context);
  const source = optionalString(record, "source", context);
  if (source !== undefined && source !== "imported") {
    return invalid(`${context}.source must be "imported" when provided.`);
  }
  const attribution = optionalString(record, "attribution", context);
  const license = optionalString(record, "license", context);
  const metadata = optionalJson(record, "metadata", context);
  const enabled = optionalBoolean(record, "enabled", context);
  const packId = optionalString(record, "packId", context);
  return {
    id: requireString(record, "id", context),
    name: requireString(record, "name", context),
    languageId: requireString(record, "languageId", context),
    createdAt: requireDateString(record, "createdAt", context),
    updatedAt: requireDateString(record, "updatedAt", context),
    ...(category === undefined ? {} : { category }),
    ...(description === undefined ? {} : { description }),
    ...(version === undefined ? {} : { version }),
    ...(source === undefined ? {} : { source: "imported" }),
    ...(attribution === undefined ? {} : { attribution }),
    ...(license === undefined ? {} : { license }),
    ...(metadata === undefined ? {} : { metadata }),
    ...(enabled === undefined ? {} : { enabled }),
    ...(packId === undefined ? {} : { packId }),
  };
}

function parseCustomItem(value: unknown, context: string): CustomItemRecord {
  const record = asObject(value, context);
  if (!("data" in record)) {
    return invalid(`${context}.data is required.`);
  }
  if (!isJsonValue(record.data)) {
    return invalid(`${context}.data must be a JSON-compatible value.`);
  }
  const tags =
    record.tags === undefined
      ? undefined
      : optionalStringArray(record, "tags", context);
  const level = optionalString(record, "level", context);
  const source = optionalString(record, "source", context);
  const relatedItemIds =
    record.relatedItemIds === undefined
      ? undefined
      : optionalStringArray(record, "relatedItemIds", context);
  const media = optionalMedia(record, "media", context);
  const difficulty =
    record.difficulty === undefined
      ? undefined
      : requireNonNegativeNumber(record, "difficulty", context);
  return {
    id: requireString(record, "id", context),
    collectionId: requireString(record, "collectionId", context),
    languageId: requireString(record, "languageId", context),
    type: requireString(record, "type", context),
    data: record.data,
    createdAt: requireDateString(record, "createdAt", context),
    updatedAt: requireDateString(record, "updatedAt", context),
    ...(tags === undefined ? {} : { tags }),
    ...(level === undefined ? {} : { level }),
    ...(difficulty === undefined ? {} : { difficulty }),
    ...(source === undefined ? {} : { source }),
    ...(relatedItemIds === undefined ? {} : { relatedItemIds }),
    ...(media === undefined ? {} : { media }),
  };
}

function parseMediaAsset(value: unknown, context: string): MediaAssetRecord {
  const record = asObject(value, context);
  const blob = record.blob;
  if (typeof Blob === "undefined" || !(blob instanceof Blob)) {
    return invalid(`${context}.blob must be a Blob.`);
  }
  const packId = optionalString(record, "packId", context);
  const collectionId = optionalString(record, "collectionId", context);
  const path = optionalString(record, "path", context);
  const kind = optionalString(record, "kind", context);
  if (
    kind !== undefined &&
    kind !== "audio" &&
    kind !== "image" &&
    kind !== "video" &&
    kind !== "other"
  ) {
    return invalid(
      `${context}.kind must be "audio", "image", "video", or "other".`,
    );
  }
  const compression = optionalString(record, "compression", context);
  if (compression !== undefined && compression !== "gzip") {
    return invalid(`${context}.compression must be "gzip" when present.`);
  }
  return {
    id: requireString(record, "id", context),
    ...(packId === undefined ? {} : { packId }),
    ...(collectionId === undefined ? {} : { collectionId }),
    ...(path === undefined ? {} : { path }),
    ...(kind === undefined ? {} : { kind }),
    mimeType: requireString(record, "mimeType", context),
    ...(compression === undefined ? {} : { compression }),
    blob,
    createdAt: requireDateString(record, "createdAt", context),
    updatedAt: requireDateString(record, "updatedAt", context),
  };
}

const RECORD_VALIDATORS: {
  readonly [K in StoreName]: (
    value: unknown,
    context: string,
  ) => StoreRecordMap[K];
} = {
  studySets: parseStudySet,
  progress: parseProgress,
  reviewHistory: parseReviewHistory,
  settings: parseSetting,
  syncState: parseSyncState,
  bookmarks: parseBookmark,
  notes: parseNote,
  courseProgress: parseCourseProgress,
  installedPacks: parseInstalledPack,
  customCollections: parseCustomCollection,
  customItems: parseCustomItem,
  mediaAssets: parseMediaAsset,
};

function isBackupStoreName(value: string): value is BackupStoreName {
  return (BACKUP_STORE_NAMES as readonly string[]).includes(value);
}

/**
 * Mirrors the unique index declared in the database schema. Merge and
 * validation must enforce it because the ID primary key alone is not enough.
 */
function uniqueConstraintKey<K extends StoreName>(
  store: K,
  record: StoreRecordMap[K],
): string | undefined {
  if (store !== "progress") {
    return undefined;
  }
  const progress = record as ProgressRecord;
  return `${progress.studySetId}\u0000${progress.itemId}`;
}

function validateRecord<K extends StoreName>(
  store: K,
  value: unknown,
  context: string,
): StoreRecordMap[K] {
  const parsed = RECORD_VALIDATORS[store](value, context) as StoreRecordMap[K];
  const sync = optionalSyncMetadata(asObject(value, context), context);
  return (
    sync === undefined ? parsed : { ...parsed, sync }
  ) as StoreRecordMap[K];
}

function parseStoreRecords<K extends StoreName>(
  store: K,
  rawRecords: unknown,
): StoreRecordMap[K][] {
  if (!Array.isArray(rawRecords)) {
    return invalid(`Backup.data.${store} must be an array.`);
  }

  const seenIds = new Set<string>();
  const seenUniqueKeys = new Set<string>();
  return rawRecords.map((record, index) => {
    const context = `Backup.data.${store}[${index}]`;
    const parsed = validateRecord(store, record, context);
    if (seenIds.has(parsed.id)) {
      return invalid(`${context}.id "${parsed.id}" is duplicated.`);
    }
    seenIds.add(parsed.id);

    const uniqueKey = uniqueConstraintKey(store, parsed);
    if (uniqueKey !== undefined) {
      if (seenUniqueKeys.has(uniqueKey)) {
        return invalid(
          `${context} uses the same study set and item as an earlier progress record.`,
        );
      }
      seenUniqueKeys.add(uniqueKey);
    }

    return parsed;
  });
}

/**
 * Validates the complete backup envelope and every record before the caller
 * writes anything. Unknown stores and duplicate IDs are rejected.
 */
export function parseBackup(input: unknown): BackupFile {
  const root = asObject(input, "Backup");

  if (root.format !== BACKUP_FORMAT) {
    return invalid(`Backup format must be "${BACKUP_FORMAT}".`);
  }

  if (root.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return invalid(
      `Unsupported backup schema version. Expected ${BACKUP_SCHEMA_VERSION}.`,
    );
  }

  const appVersion = requireString(root, "appVersion", "Backup");
  const exportedAt = requireDateString(root, "exportedAt", "Backup");
  const rawData = asObject(root.data, "Backup.data");

  const unknownStores = Object.keys(rawData).filter(
    (store) => !isBackupStoreName(store),
  );
  if (unknownStores.length > 0) {
    return invalid(`Backup contains unsupported store "${unknownStores[0]}".`);
  }

  const data: BackupData = {
    studySets: parseStoreRecords("studySets", rawData.studySets),
    progress: parseStoreRecords("progress", rawData.progress),
    reviewHistory: parseStoreRecords("reviewHistory", rawData.reviewHistory),
    settings: parseStoreRecords("settings", rawData.settings),
    bookmarks: parseStoreRecords("bookmarks", rawData.bookmarks),
    notes: parseStoreRecords("notes", rawData.notes),
    // Backups created before course progression existed omit this store.
    courseProgress:
      rawData.courseProgress === undefined
        ? []
        : parseStoreRecords("courseProgress", rawData.courseProgress),
    installedPacks: parseStoreRecords("installedPacks", rawData.installedPacks),
    customCollections: parseStoreRecords(
      "customCollections",
      rawData.customCollections,
    ),
    customItems: parseStoreRecords("customItems", rawData.customItems),
  };

  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion,
    exportedAt,
    data,
  };
}

export function parseBackupText(text: string): BackupFile {
  if (new TextEncoder().encode(text).byteLength > MAX_BACKUP_BYTES) {
    return invalid(
      `Backup file is too large. Maximum size is ${MAX_BACKUP_BYTES} bytes.`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    return invalid("Backup is not valid JSON.");
  }

  return parseBackup(parsed);
}

export function serializeBackup(backup: BackupFile): string {
  if (!isJsonValue(backup)) {
    throw new BackupValidationError(
      "Backup contains values that are not JSON-compatible.",
    );
  }

  const text = `${JSON.stringify(backup, null, 2)}\n`;
  if (new TextEncoder().encode(text).byteLength > MAX_BACKUP_BYTES) {
    throw new BackupValidationError(
      `Backup is too large. Maximum size is ${MAX_BACKUP_BYTES} bytes.`,
    );
  }

  return text;
}

export async function createBackup(
  adapter: StorageAdapter,
  options: {
    readonly appVersion: string;
    readonly now?: Date;
  },
): Promise<BackupFile> {
  if (options.appVersion.trim().length === 0) {
    throw new BackupValidationError("Application version is required.");
  }

  const data: BackupData = {
    studySets: await adapter.getAll("studySets"),
    progress: await adapter.getAll("progress"),
    reviewHistory: await adapter.getAll("reviewHistory"),
    settings: await adapter.getAll("settings"),
    bookmarks: await adapter.getAll("bookmarks"),
    notes: await adapter.getAll("notes"),
    courseProgress: await adapter.getAll("courseProgress"),
    installedPacks: await adapter.getAll("installedPacks"),
    customCollections: await adapter.getAll("customCollections"),
    customItems: await adapter.getAll("customItems"),
  };

  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: options.appVersion,
    exportedAt: (options.now ?? new Date()).toISOString(),
    data,
  };
}

/**
 * A restored backup can contain records that were already synchronized on the
 * device that produced it. They must upload from this device as a new change,
 * otherwise a peer copy would silently win on the next synchronization.
 */
function stageImportedRecord(record: AnyStoredRecord): AnyStoredRecord {
  const sync = (record as { readonly sync?: SyncRecordMetadata }).sync;
  if (sync?.status !== "synced") {
    return record;
  }
  return { ...record, sync: pendingSyncMetadata(sync) };
}

function stagedRecords(records: readonly AnyStoredRecord[]): AnyStoredRecord[] {
  return records.map(stageImportedRecord);
}

/**
 * Merge keeps local records whose IDs already exist. Replace clears the
 * personal-data stores first and therefore requires explicit confirmation.
 * Media assets are intentionally outside the JSON backup format.
 */
export async function importBackup(
  adapter: StorageAdapter,
  input: unknown,
  options: BackupImportOptions,
): Promise<BackupImportSummary> {
  const backup = parseBackup(input);

  if (options.mode === "replace" && options.confirmReplace !== true) {
    throw new BackupValidationError(
      "Replacing all local data requires explicit confirmation.",
    );
  }

  const stores = {} as Record<BackupStoreName, BackupImportStoreSummary>;

  if (options.mode === "replace") {
    const staged = Object.fromEntries(
      BACKUP_STORE_NAMES.map((store) => [
        store,
        stagedRecords(backup.data[store]),
      ]),
    ) as unknown as BackupData;
    await adapter.writeAll(staged, { replace: true });
    for (const store of BACKUP_STORE_NAMES) {
      stores[store] = {
        imported: backup.data[store].length,
        skipped: 0,
      };
    }
  } else {
    const writeEntries: [BackupStoreName, AnyStoredRecord[]][] = [];

    for (const store of BACKUP_STORE_NAMES) {
      const existing = await adapter.getAll(store);
      const existingIds = new Set(existing.map((record) => record.id));
      const existingUniqueKeys = new Set<string>();
      for (const record of existing) {
        const uniqueKey = uniqueConstraintKey(store, record);
        if (uniqueKey !== undefined) {
          existingUniqueKeys.add(uniqueKey);
        }
      }

      const added = backup.data[store].filter((record) => {
        if (existingIds.has(record.id)) {
          return false;
        }

        const uniqueKey = uniqueConstraintKey(store, record);
        if (uniqueKey !== undefined && existingUniqueKeys.has(uniqueKey)) {
          return false;
        }

        existingIds.add(record.id);
        if (uniqueKey !== undefined) {
          existingUniqueKeys.add(uniqueKey);
        }
        return true;
      });

      stores[store] = {
        imported: added.length,
        skipped: backup.data[store].length - added.length,
      };

      if (added.length > 0) {
        writeEntries.push([store, stagedRecords(added)]);
      }
    }

    const writes = Object.fromEntries(
      writeEntries,
    ) as unknown as StorageWriteValues;
    await adapter.writeAll(writes, { replace: false });
  }

  let imported = 0;
  let skipped = 0;
  for (const summary of Object.values(stores)) {
    imported += summary.imported;
    skipped += summary.skipped;
  }

  return {
    mode: options.mode,
    imported,
    skipped,
    total: imported + skipped,
    stores,
  };
}

export function countBackupRecords(backup: BackupFile): number {
  return BACKUP_STORE_NAMES.reduce(
    (total, store) => total + backup.data[store].length,
    0,
  );
}
