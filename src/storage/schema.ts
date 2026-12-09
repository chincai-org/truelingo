import type { StoreName } from "./types";

export const DATABASE_NAME = "truelingo";
export const DATABASE_VERSION = 2;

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
  apply(database: IDBDatabase): void;
}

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
    if (definition.name === "courseProgress") {
      continue;
    }
    createStore(database, definition);
  }
}

function addCourseProgress(database: IDBDatabase): void {
  createStore(database, requireStoreDefinition("courseProgress"));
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
): void {
  for (const migration of MIGRATIONS) {
    if (migration.version > oldVersion) {
      migration.apply(database);
    }
  }
}
