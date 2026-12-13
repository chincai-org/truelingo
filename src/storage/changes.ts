import type {
  StorageAdapter,
  StorageWriteOptions,
  StorageWriteValues,
  StoreName,
} from "./types";

export type StorageChangeListener = (stores: readonly StoreName[]) => void;

const listeners = new WeakMap<StorageAdapter, Set<StorageChangeListener>>();
const innerAdapters = new WeakMap<StorageAdapter, StorageAdapter>();

function notify(adapter: StorageAdapter, stores: readonly StoreName[]): void {
  const set = listeners.get(adapter);
  if (set === undefined || stores.length === 0) {
    return;
  }
  for (const listener of [...set]) {
    try {
      listener(stores);
    } catch {
      // A listener must not turn a successful write into a failure.
      console.warn("TrueLingo storage change listener failed.");
    }
  }
}

export function subscribeStorageChanges(
  adapter: StorageAdapter,
  listener: StorageChangeListener,
): () => void {
  let set = listeners.get(adapter);
  if (set === undefined) {
    set = new Set();
    listeners.set(adapter, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
  };
}

function writtenStores(values: StorageWriteValues): StoreName[] {
  return (Object.keys(values) as StoreName[]).filter(
    (store) => values[store] !== undefined,
  );
}

/**
 * Wraps an adapter so successful mutations notify listeners. Reads and failed
 * writes stay silent.
 */
export function createObservableStorage(inner: StorageAdapter): StorageAdapter {
  const adapter: StorageAdapter = {
    mode: inner.mode,
    persistent: inner.persistent,
    initialize: () => inner.initialize(),
    close: () => inner.close(),
    get: (store, key) => inner.get(store, key),
    getAll: (store) => inner.getAll(store),
    count: (store) => inner.count(store),

    async put(store, value) {
      await inner.put(store, value);
      notify(adapter, [store]);
    },

    async delete(store, key) {
      await inner.delete(store, key);
      notify(adapter, [store]);
    },

    async clear(store) {
      await inner.clear(store);
      notify(adapter, [store]);
    },

    async writeAll(
      values: StorageWriteValues,
      options?: StorageWriteOptions,
    ): Promise<void> {
      await inner.writeAll(values, options);
      notify(adapter, writtenStores(values));
    },
  };
  innerAdapters.set(adapter, inner);
  return adapter;
}

/**
 * Returns the wrapped adapter unchanged when it is not observable. The sync
 * engine writes through the inner adapter so marking records as synced does not
 * schedule another synchronization.
 */
export function unobserveStorage(adapter: StorageAdapter): StorageAdapter {
  return innerAdapters.get(adapter) ?? adapter;
}
