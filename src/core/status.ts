import type { StorageCapability } from "../storage/types";

export type OfflineState =
  | "unsupported"
  | "checking"
  | "registering"
  | "ready"
  | "error";

export interface OfflineStatus {
  readonly supported: boolean;
  readonly state: OfflineState;
  readonly ready: boolean;
  readonly version?: string;
  readonly cached?: number;
  readonly total?: number;
  readonly missing?: readonly string[];
  readonly updateAvailable: boolean;
  readonly detail: string;
}

export interface AppStatus {
  readonly storage: StorageCapability;
  readonly offline: OfflineStatus;
}

export interface StatusStore {
  get(): AppStatus;
  update(patch: Partial<AppStatus>): void;
  subscribe(listener: (status: AppStatus) => void): () => void;
}

export function createStatusStore(initial: AppStatus): StatusStore {
  let current = initial;
  const listeners = new Set<(status: AppStatus) => void>();

  return {
    get() {
      return current;
    },
    update(patch) {
      current = { ...current, ...patch };
      for (const listener of listeners) {
        listener(current);
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
