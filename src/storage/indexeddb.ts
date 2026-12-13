import { StorageError, toStorageError } from "./errors";
import { applyMigrations, DATABASE_NAME, DATABASE_VERSION } from "./schema";
import {
  type AnyStoredRecord,
  assertStoredRecord,
  isStoreName,
  type StorageAdapter,
  type StorageWriteOptions,
  type StorageWriteValues,
  type StoreName,
  type StoreRecordMap,
} from "./types";

export interface IndexedDbAdapterOptions {
  readonly factory: IDBFactory;
  readonly databaseName?: string;
  readonly timeoutMs?: number;
}

function assertStore(store: string): asserts store is StoreName {
  if (!isStoreName(store)) {
    throw new TypeError(`Unknown storage store "${store}".`);
  }
}

function writeEntries(
  values: StorageWriteValues,
): [StoreName, readonly AnyStoredRecord[]][] {
  const entries: [StoreName, readonly AnyStoredRecord[]][] = [];

  for (const [store, records] of Object.entries(values)) {
    assertStore(store);
    if (records === undefined) {
      continue;
    }

    for (const record of records) {
      assertStoredRecord(record);
    }
    entries.push([store, records]);
  }

  return entries;
}

export function createIndexedDbAdapter(
  options: IndexedDbAdapterOptions,
): StorageAdapter {
  const databaseName = options.databaseName ?? DATABASE_NAME;
  const timeoutMs = options.timeoutMs ?? 5000;
  let database: IDBDatabase | null = null;

  const getDatabase = (): IDBDatabase => {
    if (database === null) {
      throw new StorageError("IndexedDB storage has not been initialized.", {
        operation: "initialize",
      });
    }
    return database;
  };

  const open = (): Promise<void> =>
    new Promise((resolve, reject) => {
      let settled = false;
      let upgradeError: unknown;
      let timeout: ReturnType<typeof globalThis.setTimeout> | undefined;

      const finish = (error?: unknown): void => {
        if (settled) {
          return;
        }
        settled = true;
        if (timeout !== undefined) {
          globalThis.clearTimeout(timeout);
        }
        if (error === undefined) {
          resolve();
        } else {
          reject(toStorageError("open", undefined, error));
        }
      };

      timeout = globalThis.setTimeout(() => {
        finish(new Error(`IndexedDB did not open within ${timeoutMs} ms.`));
      }, timeoutMs);

      let request: IDBOpenDBRequest;
      try {
        request = options.factory.open(databaseName, DATABASE_VERSION);
      } catch (error) {
        finish(error);
        return;
      }

      request.onupgradeneeded = (event) => {
        try {
          applyMigrations(
            request.result,
            event.oldVersion,
            request.transaction ?? undefined,
          );
        } catch (error) {
          upgradeError = error;
          request.transaction?.abort();
        }
      };

      request.onblocked = () => {
        finish(
          new Error(
            "IndexedDB is blocked by another tab or connection. Close other tabs and reload.",
          ),
        );
      };

      request.onerror = () => {
        finish(
          upgradeError ?? request.error ?? new Error("IndexedDB open failed."),
        );
      };

      request.onsuccess = () => {
        if (settled) {
          request.result.close();
          return;
        }

        const opened = request.result;
        database = opened;
        opened.onversionchange = () => {
          opened.close();
          if (database === opened) {
            database = null;
          }
        };
        finish();
      };
    });

  const runRead = <T>(
    store: StoreName,
    createRequest: (objectStore: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> =>
    new Promise((resolve, reject) => {
      let transaction: IDBTransaction;
      try {
        transaction = getDatabase().transaction(store, "readonly");
      } catch (error) {
        reject(toStorageError("read", store, error));
        return;
      }

      let settled = false;
      const fail = (error: unknown): void => {
        if (settled) {
          return;
        }
        settled = true;
        reject(toStorageError("read", store, error));
      };

      let request: IDBRequest<T>;
      try {
        request = createRequest(transaction.objectStore(store));
      } catch (error) {
        transaction.abort();
        fail(error);
        return;
      }

      request.onsuccess = () => {
        if (settled) {
          return;
        }
        settled = true;
        resolve(request.result);
      };
      request.onerror = () => {
        fail(request.error ?? new Error("IndexedDB read failed."));
      };
      transaction.onabort = () => {
        fail(transaction.error ?? new Error("IndexedDB read was aborted."));
      };
    });

  const runWrite = (
    store: StoreName,
    createRequest: (objectStore: IDBObjectStore) => IDBRequest,
  ): Promise<void> =>
    new Promise((resolve, reject) => {
      let transaction: IDBTransaction;
      try {
        transaction = getDatabase().transaction(store, "readwrite");
      } catch (error) {
        reject(toStorageError("write", store, error));
        return;
      }

      let settled = false;
      let requestError: unknown;

      const fail = (error: unknown): void => {
        if (settled) {
          return;
        }
        settled = true;
        reject(toStorageError("write", store, error));
      };

      transaction.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      transaction.onabort = () => {
        fail(
          requestError ??
            transaction.error ??
            new Error("IndexedDB write was aborted."),
        );
      };
      transaction.onerror = () => {
        requestError =
          transaction.error ?? new Error("IndexedDB write failed.");
      };

      try {
        const request = createRequest(transaction.objectStore(store));
        request.onerror = () => {
          requestError = request.error ?? new Error("IndexedDB write failed.");
        };
      } catch (error) {
        try {
          transaction.abort();
        } catch {
          // The transaction may already be inactive.
        }
        fail(error);
      }
    });

  return {
    mode: "indexeddb",
    persistent: true,

    async initialize() {
      if (database !== null) {
        return;
      }
      await open();
    },

    close() {
      database?.close();
      database = null;
    },

    async get<K extends StoreName>(
      store: K,
      key: string,
    ): Promise<StoreRecordMap[K] | undefined> {
      assertStore(store);
      return runRead(store, (objectStore) => objectStore.get(key)) as Promise<
        StoreRecordMap[K] | undefined
      >;
    },

    async put<K extends StoreName>(
      store: K,
      value: StoreRecordMap[K],
    ): Promise<void> {
      assertStore(store);
      assertStoredRecord(value);
      await runWrite(store, (objectStore) => objectStore.put(value));
    },

    async delete(store: StoreName, key: string): Promise<void> {
      assertStore(store);
      await runWrite(store, (objectStore) => objectStore.delete(key));
    },

    async getAll<K extends StoreName>(store: K): Promise<StoreRecordMap[K][]> {
      assertStore(store);
      return runRead(store, (objectStore) => objectStore.getAll()) as Promise<
        StoreRecordMap[K][]
      >;
    },

    async clear(store: StoreName): Promise<void> {
      assertStore(store);
      await runWrite(store, (objectStore) => objectStore.clear());
    },

    async count(store: StoreName): Promise<number> {
      assertStore(store);
      return runRead(store, (objectStore) => objectStore.count());
    },

    async writeAll(
      values: StorageWriteValues,
      options: StorageWriteOptions = {},
    ): Promise<void> {
      const entries = writeEntries(values);
      if (entries.length === 0) {
        return;
      }

      const storeNames = entries.map(([store]) => store);
      let transaction: IDBTransaction;
      try {
        transaction = getDatabase().transaction(storeNames, "readwrite");
      } catch (error) {
        throw toStorageError("writeAll", undefined, error);
      }

      await new Promise<void>((resolve, reject) => {
        let settled = false;
        let requestError: unknown;

        const fail = (error: unknown): void => {
          if (settled) {
            return;
          }
          settled = true;
          reject(toStorageError("writeAll", undefined, error));
        };

        transaction.oncomplete = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        transaction.onabort = () => {
          fail(
            requestError ??
              transaction.error ??
              new Error("IndexedDB batch write was aborted."),
          );
        };
        transaction.onerror = () => {
          requestError =
            transaction.error ?? new Error("IndexedDB batch write failed.");
        };

        try {
          const expected = options.expectedRevisions;
          for (const [store, records] of entries) {
            const objectStore = transaction.objectStore(store);
            if (options.replace === true) {
              objectStore.clear();
            }
            for (const record of records) {
              const key = `${store}:${record.id}`;
              if (
                expected === undefined ||
                options.replace === true ||
                !Object.hasOwn(expected, key)
              ) {
                objectStore.put(record);
                continue;
              }
              // Compare and write in the same transaction so a concurrent edit
              // cannot slip between the read and the write.
              const request = objectStore.get(record.id);
              request.onsuccess = () => {
                const stored = request.result as AnyStoredRecord | undefined;
                const current = stored?.sync?.revision ?? -1;
                if (current === expected[key]) {
                  objectStore.put(record);
                }
              };
            }
          }
        } catch (error) {
          try {
            transaction.abort();
          } catch {
            // The transaction may already be inactive.
          }
          fail(error);
        }
      });
    },
  };
}
