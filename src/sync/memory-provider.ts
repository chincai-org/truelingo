import {
  type RemoteSyncSnapshot,
  type SyncProvider,
  SyncProviderConflictError,
  type SyncWriteOptions,
} from "./provider";

export { SyncProviderConflictError } from "./provider";

/**
 * In-memory provider used to test the synchronization engine without network
 * access. It models revision-guarded writes like real providers should.
 */
export function createMemorySyncProvider(
  initial?: RemoteSyncSnapshot,
): SyncProvider {
  let current = initial;
  let revisionCounter = initial === undefined ? 0 : 1;

  return {
    async read() {
      return current;
    },

    async write(payload: string, options: SyncWriteOptions = {}) {
      if (
        options.expectedRevision !== undefined &&
        options.expectedRevision !== current?.revision
      ) {
        throw new SyncProviderConflictError(
          "The remote revision changed before the upload.",
        );
      }
      revisionCounter += 1;
      current = {
        revision: `revision-${revisionCounter}`,
        payload,
      };
      return current;
    },
  };
}

/**
 * Object-store variant for delta tests. `read()`/`write()` still model a legacy
 * single document so migration behavior can be tested.
 */
export function createMemorySyncObjectProvider(
  initial?: RemoteSyncSnapshot,
): SyncProvider {
  let legacy = initial;
  let legacyCounter = initial === undefined ? 0 : 1;
  let objectCounter = 0;
  const objects = new Map<string, RemoteSyncSnapshot>();

  return {
    async read() {
      return legacy;
    },

    async write(payload: string, options: SyncWriteOptions = {}) {
      if (
        options.expectedRevision !== undefined &&
        options.expectedRevision !== legacy?.revision
      ) {
        throw new SyncProviderConflictError(
          "The remote revision changed before the upload.",
        );
      }
      legacyCounter += 1;
      legacy = { revision: `revision-${legacyCounter}`, payload };
      return legacy;
    },

    objects: {
      async list() {
        return [...objects.keys()];
      },

      async read(key: string) {
        return objects.get(key);
      },

      async write(key: string, payload: string) {
        if (objects.has(key)) {
          throw new SyncProviderConflictError("That object already exists.");
        }
        objectCounter += 1;
        const snapshot = { revision: `object-${objectCounter}`, payload };
        objects.set(key, snapshot);
        return snapshot;
      },

      async remove(key: string) {
        objects.delete(key);
      },
    },
  };
}
