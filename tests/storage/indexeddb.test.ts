import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { createIndexedDbAdapter } from "../../src/storage/indexeddb";
import { applyMigrations, STORE_DEFINITIONS } from "../../src/storage/schema";
import { STORE_NAMES } from "../../src/storage/types";
import { describeStorageContract } from "./contract";
import { recordFor } from "./fixtures";

let databaseCounter = 0;

function nextDatabaseName(): string {
  databaseCounter += 1;
  return `truelingo-test-${databaseCounter}`;
}

function openExistingDatabase(
  factory: IDBFactory,
  name: string,
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(name);
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error);
    };
  });
}

describeStorageContract("IndexedDB storage adapter", async () => {
  const factory = new IDBFactory();
  return createIndexedDbAdapter({
    factory,
    databaseName: nextDatabaseName(),
  });
});

describe("IndexedDB storage adapter", () => {
  it("persists records when the adapter is reopened", async () => {
    const factory = new IDBFactory();
    const databaseName = nextDatabaseName();
    const first = createIndexedDbAdapter({ factory, databaseName });
    await first.initialize();
    const record = recordFor("studySets", "persisted");
    await first.put("studySets", record);
    first.close();

    const second = createIndexedDbAdapter({ factory, databaseName });
    await second.initialize();
    expect(await second.get("studySets", "persisted")).toEqual(record);
    second.close();
  });

  it("creates every store with its indexes", async () => {
    const factory = new IDBFactory();
    const databaseName = nextDatabaseName();
    const adapter = createIndexedDbAdapter({ factory, databaseName });
    await adapter.initialize();
    adapter.close();

    const database = await openExistingDatabase(factory, databaseName);
    expect([...database.objectStoreNames].sort()).toEqual(
      [...STORE_NAMES].sort(),
    );

    const transaction = database.transaction([...STORE_NAMES], "readonly");
    for (const definition of STORE_DEFINITIONS) {
      const store = transaction.objectStore(definition.name);
      expect(store.keyPath).toBe(definition.keyPath);
      expect([...store.indexNames].sort()).toEqual(
        definition.indexes.map((index) => index.name).sort(),
      );

      for (const indexDefinition of definition.indexes) {
        const index = store.index(indexDefinition.name);
        expect(index.keyPath).toEqual(indexDefinition.keyPath);
        expect(index.unique).toBe(indexDefinition.unique ?? false);
      }
    }
    database.close();
  });

  it("reports operations attempted before initialization", async () => {
    const factory = new IDBFactory();
    const adapter = createIndexedDbAdapter({
      factory,
      databaseName: nextDatabaseName(),
    });

    await expect(adapter.get("studySets", "missing")).rejects.toThrow(
      /has not been initialized/,
    );
  });

  it("replays every migration for a fresh database", () => {
    const createdStores = new Map<string, string[]>();
    const database = {
      createObjectStore(name: string) {
        const indexes: string[] = [];
        createdStores.set(name, indexes);
        return {
          createIndex(indexName: string) {
            indexes.push(indexName);
          },
        };
      },
    } as unknown as IDBDatabase;

    applyMigrations(database, 0);

    expect([...createdStores.keys()].sort()).toEqual([...STORE_NAMES].sort());
    for (const definition of STORE_DEFINITIONS) {
      expect(createdStores.get(definition.name)).toEqual(
        definition.indexes.map((index) => index.name),
      );
    }
  });

  it("upgrades a version 1 database with course progression and sync state", () => {
    const createdStores = new Map<string, string[]>();
    const database = {
      createObjectStore(name: string) {
        if (name !== "courseProgress" && name !== "syncState") {
          throw new Error(`Unexpected store recreation: ${name}`);
        }
        const indexes: string[] = [];
        createdStores.set(name, indexes);
        return {
          createIndex(indexName: string) {
            indexes.push(indexName);
          },
        };
      },
    } as unknown as IDBDatabase;

    applyMigrations(database, 1);

    expect([...createdStores.keys()]).toEqual(["courseProgress", "syncState"]);
    expect(createdStores.get("courseProgress")).toEqual([
      "courseId",
      "updatedAt",
    ]);
    expect(createdStores.get("syncState")).toEqual([]);
  });
});
