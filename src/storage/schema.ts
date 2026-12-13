import {
  LEGACY_DEVICE_ID,
  LEGACY_SCHEDULING_ALGORITHM,
  LEGACY_SCHEDULING_VERSION,
} from "./sync";
import type { StoreName } from "./types";

export const DATABASE_NAME = "truelingo";
export const DATABASE_VERSION = 3;

export interface StoreIndexDefinition {
  readonly name: string;
  readonly keyPath: string | readonly string[];
  readonly unique?: boolean;
}

export interface StoreDefinition {
  readonly name: StoreName;
  readonly keyPath: string;
  readonly indexes: readonly StoreIndexDefinition[];
}

export const STORE_DEFINITIONS: readonly StoreDefinition[] = [
  {
    name: "studySets",
    keyPath: "id",
    indexes: [
      { name: "updatedAt", keyPath: "updatedAt" },
      { name: "name", keyPath: "name" },
    ],
  },
  {
    name: "progress",
    keyPath: "id",
    indexes: [
      { name: "studySetId", keyPath: "studySetId" },
      { name: "itemId", keyPath: "itemId" },
      { name: "dueAt", keyPath: "dueAt" },
      {
        name: "studySetId_itemId",
        keyPath: ["studySetId", "itemId"],
        unique: true,
      },
    ],
  },
  {
    name: "reviewHistory",
    keyPath: "id",
    indexes: [
      { name: "studySetId", keyPath: "studySetId" },
      { name: "itemId", keyPath: "itemId" },
      { name: "reviewedAt", keyPath: "reviewedAt" },
    ],
  },
  {
    name: "settings",
    keyPath: "id",
    indexes: [{ name: "updatedAt", keyPath: "updatedAt" }],
  },
  {
    name: "syncState",
    keyPath: "id",
    indexes: [],
  },
  {
    name: "bookmarks",
    keyPath: "id",
    indexes: [
      { name: "itemId", keyPath: "itemId" },
      { name: "collectionId", keyPath: "collectionId" },
      { name: "createdAt", keyPath: "createdAt" },
    ],
  },
  {
    name: "notes",
    keyPath: "id",
    indexes: [
      { name: "itemId", keyPath: "itemId" },
      { name: "updatedAt", keyPath: "updatedAt" },
    ],
  },
  {
    name: "courseProgress",
    keyPath: "id",
    indexes: [
      { name: "courseId", keyPath: "courseId" },
      { name: "updatedAt", keyPath: "updatedAt" },
    ],
  },
  {
    name: "installedPacks",
    keyPath: "id",
    indexes: [{ name: "installedAt", keyPath: "installedAt" }],
  },
  {
    name: "customCollections",
    keyPath: "id",
    indexes: [
      { name: "languageId", keyPath: "languageId" },
      { name: "updatedAt", keyPath: "updatedAt" },
    ],
  },
  {
    name: "customItems",
    keyPath: "id",
    indexes: [
      { name: "collectionId", keyPath: "collectionId" },
      { name: "languageId", keyPath: "languageId" },
      { name: "type", keyPath: "type" },
    ],
  },
  {
    name: "mediaAssets",
    keyPath: "id",
    indexes: [{ name: "packId", keyPath: "packId" }],
  },
];

interface Migration {
  readonly version: number;
  apply(database: IDBDatabase, transaction?: IDBTransaction): void;
}

/**
 * Mutable records that participate in synchronization. Review events are
 * immutable, and media bytes are synchronized separately when supported.
 */
export const SYNC_TRACKED_STORES = [
  "studySets",
  "progress",
  "settings",
  "bookmarks",
  "notes",
  "courseProgress",
  "installedPacks",
  "customCollections",
  "customItems",
] as const satisfies readonly StoreName[];

function createStore(database: IDBDatabase, definition: StoreDefinition): void {
  const store = database.createObjectStore(definition.name, {
    keyPath: definition.keyPath,
  });

  for (const index of definition.indexes) {
    store.createIndex(index.name, index.keyPath, {
      unique: index.unique ?? false,
    });
  }
}

function requireStoreDefinition(name: StoreName): StoreDefinition {
  const definition = STORE_DEFINITIONS.find((entry) => entry.name === name);
  if (definition === undefined) {
    throw new Error(`The "${name}" store definition is missing.`);
  }
  return definition;
}

/**
 * Version 1 predates course progression. Keep this list frozen so a fresh
 * database still replays the same history as an upgraded database.
 */
function createInitialSchema(database: IDBDatabase): void {
  for (const definition of STORE_DEFINITIONS) {
    if (
      definition.name === "courseProgress" ||
      definition.name === "syncState"
    ) {
      continue;
    }
    createStore(database, definition);
  }
}

function addCourseProgress(database: IDBDatabase): void {
  createStore(database, requireStoreDefinition("courseProgress"));
}

/**
 * Adds synchronization metadata without touching scheduling values. Existing
 * mutable records become pending uploads, and old review events get explicit
 * legacy provenance because their original device and scheduler are unknown.
 */
function addSyncMetadata(
  database: IDBDatabase,
  transaction?: IDBTransaction,
): void {
  createStore(database, requireStoreDefinition("syncState"));
  if (transaction === undefined) {
    return;
  }

  for (const name of SYNC_TRACKED_STORES) {
    const request = transaction.objectStore(name).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor === null) {
        return;
      }
      const record = cursor.value as Record<string, unknown>;
      if (record.sync === undefined) {
        cursor.update({ ...record, sync: { status: "pending", revision: 0 } });
      }
      cursor.continue();
    };
  }

  const reviews = transaction.objectStore("reviewHistory").openCursor();
  reviews.onsuccess = () => {
    const cursor = reviews.result;
    if (cursor === null) {
      return;
    }
    const record = cursor.value as Record<string, unknown>;
    if (
      record.deviceId === undefined ||
      record.schedulingAlgorithm === undefined ||
      record.schedulingVersion === undefined
    ) {
      cursor.update({
        ...record,
        deviceId: record.deviceId ?? LEGACY_DEVICE_ID,
        schedulingAlgorithm:
          record.schedulingAlgorithm ?? LEGACY_SCHEDULING_ALGORITHM,
        schedulingVersion:
          record.schedulingVersion ?? LEGACY_SCHEDULING_VERSION,
      });
    }
    cursor.continue();
  };
}

const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    apply: createInitialSchema,
  },
  {
    version: 2,
    apply: addCourseProgress,
  },
  {
    version: 3,
    apply: addSyncMetadata,
  },
];

const latestMigration = MIGRATIONS[MIGRATIONS.length - 1];
if (
  latestMigration === undefined ||
  latestMigration.version !== DATABASE_VERSION
) {
  throw new Error("The storage schema version does not match the migrations.");
}

/**
 * Applies every migration newer than the database's current version. IndexedDB
 * runs this inside the version-change transaction, so a failure aborts the
 * upgrade and leaves the previous database intact.
 */
export function applyMigrations(
  database: IDBDatabase,
  oldVersion: number,
  transaction?: IDBTransaction,
): void {
  for (const migration of MIGRATIONS) {
    if (migration.version > oldVersion) {
      migration.apply(database, transaction);
    }
  }
}
