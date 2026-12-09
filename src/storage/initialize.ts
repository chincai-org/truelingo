import { describeStorageError } from "./errors";
import { createIndexedDbAdapter } from "./indexeddb";
import { createMemoryAdapter } from "./memory";
import type {
  StorageAdapter,
  StorageCapability,
  StorageInitialization,
} from "./types";

export interface InitializeStorageOptions {
  readonly indexedDb?: IDBFactory;
  readonly databaseName?: string;
  readonly timeoutMs?: number;
}

function memoryStorage(detail: string, error?: string): StorageInitialization {
  return {
    adapter: createMemoryAdapter(),
    capability: {
      mode: "memory",
      persistent: false,
      detail,
      ...(error === undefined ? {} : { error }),
    },
  };
}

/**
 * Opening IndexedDB can succeed in environments that cannot write. The probe
 * record is removed immediately and uses a unique ID so it cannot collide with
 * user settings.
 */
async function verifyWritable(adapter: StorageAdapter): Promise<void> {
  const id = `__storage_probe__${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2)}`;

  await adapter.put("settings", {
    id,
    value: true,
    updatedAt: new Date().toISOString(),
  });
  await adapter.delete("settings", id);
}

/**
 * Opens the persistent database when possible. A failed or blocked upgrade
 * falls back to memory instead of deleting or bypassing existing data.
 */
export async function initializeStorage(
  options: InitializeStorageOptions = {},
): Promise<StorageInitialization> {
  let factory = options.indexedDb;

  if (factory === undefined) {
    try {
      factory = globalThis.indexedDB;
    } catch (error) {
      const message = describeStorageError(error);
      return memoryStorage(
        `IndexedDB could not be accessed: ${message} Using in-memory storage for this session; data will be lost when the page closes.`,
        message,
      );
    }
  }

  if (factory === undefined) {
    return memoryStorage(
      "This browser does not provide IndexedDB. Using in-memory storage for this session; data will be lost when the page closes.",
    );
  }

  const adapter = createIndexedDbAdapter({
    factory,
    ...(options.databaseName === undefined
      ? {}
      : { databaseName: options.databaseName }),
    ...(options.timeoutMs === undefined
      ? {}
      : { timeoutMs: options.timeoutMs }),
  });

  try {
    await adapter.initialize();
    await verifyWritable(adapter);
    const capability: StorageCapability = {
      mode: "indexeddb",
      persistent: true,
      detail:
        "IndexedDB is available and writable. Data persists across reloads in this browser; export backups for safety.",
    };
    return { adapter, capability };
  } catch (error) {
    adapter.close();
    const message = describeStorageError(error);
    return memoryStorage(
      `IndexedDB could not be initialized: ${message} Using in-memory storage for this session; data will be lost when the page closes.`,
      message,
    );
  }
}
