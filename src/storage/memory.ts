import {
  type AnyStoredRecord,
  assertStoredRecord,
  isStoreName,
  STORE_NAMES,
  type StorageAdapter,
  type StorageWriteOptions,
  type StorageWriteValues,
  type StoreName,
  type StoreRecordMap,
} from "./types";

function clone<T>(value: T): T {
  return structuredClone(value);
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

export function createMemoryAdapter(): StorageAdapter {
  const stores = new Map<StoreName, Map<string, AnyStoredRecord>>();

  for (const name of STORE_NAMES) {
    stores.set(name, new Map());
  }

  const storeFor = (store: StoreName): Map<string, AnyStoredRecord> => {
    const result = stores.get(store);
    if (result === undefined) {
      throw new TypeError(`Unknown storage store "${store}".`);
    }
    return result;
  };

  return {
    mode: "memory",
    persistent: false,

    async initialize() {
      // Nothing to initialize.
    },

    close() {
      // In-memory data lives for the lifetime of this adapter.
    },

    async get<K extends StoreName>(
      store: K,
      key: string,
    ): Promise<StoreRecordMap[K] | undefined> {
      assertStore(store);
      const value = storeFor(store).get(key);
      return value === undefined
        ? undefined
        : (clone(value) as StoreRecordMap[K]);
    },

    async put<K extends StoreName>(
      store: K,
      value: StoreRecordMap[K],
    ): Promise<void> {
      assertStore(store);
      assertStoredRecord(value);
      storeFor(store).set(value.id, clone(value) as AnyStoredRecord);
    },

    async delete(store: StoreName, key: string): Promise<void> {
      assertStore(store);
      storeFor(store).delete(key);
    },

    async getAll<K extends StoreName>(store: K): Promise<StoreRecordMap[K][]> {
      assertStore(store);
      return [...storeFor(store).values()].map(
        (value) => clone(value) as StoreRecordMap[K],
      );
    },

    async clear(store: StoreName): Promise<void> {
      assertStore(store);
      storeFor(store).clear();
    },

    async count(store: StoreName): Promise<number> {
      assertStore(store);
      return storeFor(store).size;
    },

    async writeAll(
      values: StorageWriteValues,
      options: StorageWriteOptions = {},
    ): Promise<void> {
      const entries = writeEntries(values);

      // Clone before mutating so a failed clone cannot leave a partial write.
      const prepared = entries.map(
        ([store, records]) =>
          [
            store,
            records.map((record) => clone(record) as AnyStoredRecord),
          ] as const,
      );

      const expected = options.expectedRevisions;
      for (const [store, records] of prepared) {
        const target = storeFor(store);
        if (options.replace === true) {
          target.clear();
        }
        for (const record of records) {
          if (expected !== undefined) {
            const key = `${store}:${record.id}`;
            if (Object.hasOwn(expected, key)) {
              const current = target.get(record.id)?.sync?.revision ?? -1;
              if (current !== expected[key]) {
                continue;
              }
            }
          }
          target.set(record.id, record);
        }
      }
    },
  };
}
