import { subscribeStorageChanges } from "../storage/changes";
import type { StorageAdapter, StoreName } from "../storage/types";

/** Quiet period after the last local change before one coalesced run. */
export const AUTO_SYNC_DEBOUNCE_MS = 30_000;
/** A long study session would otherwise keep pushing the quiet period ahead. */
export const AUTO_SYNC_MAX_WAIT_MS = 120_000;

const SYNCABLE_STORES: ReadonlySet<StoreName> = new Set([
  "studySets",
  "progress",
  "reviewHistory",
  "settings",
  "bookmarks",
  "notes",
  "courseProgress",
]);

export interface AutoSyncTimers {
  setTimeout(handler: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface AutoSyncOptions {
  readonly storage: StorageAdapter;
  readonly debounceMs?: number;
  readonly maxWaitMs?: number;
  readonly now?: () => number;
  readonly setTimeout?: AutoSyncTimers["setTimeout"];
  readonly clearTimeout?: AutoSyncTimers["clearTimeout"];
  readonly onError?: (error: unknown) => void;
}

export type AutoSyncRunner = () => Promise<unknown>;

export interface AutoSyncController {
  /** Arms the controller with a run, or disarms it with `undefined`. */
  configure(run: AutoSyncRunner | undefined): void;
  /** Records a local change and schedules one coalesced run. */
  markDirty(): void;
  /** Runs now when dirty, waiting for an in-flight run first. */
  flush(): Promise<void>;
  stop(): void;
  isScheduled(): boolean;
  isRunning(): boolean;
  isArmed(): boolean;
}

/**
 * Coalesces a burst of local changes into one encrypted synchronization.
 * Runs never overlap; a change during a run schedules one follow-up. The first
 * change after a quiet period also starts a maximum-wait timer so continuous
 * activity still synchronizes.
 */
export function createAutoSync(options: AutoSyncOptions): AutoSyncController {
  const debounceMs = options.debounceMs ?? AUTO_SYNC_DEBOUNCE_MS;
  const maxWaitMs = options.maxWaitMs ?? AUTO_SYNC_MAX_WAIT_MS;
  if (!Number.isFinite(debounceMs) || debounceMs < 1) {
    throw new Error("The automatic synchronization delay must be positive.");
  }
  if (!Number.isFinite(maxWaitMs) || maxWaitMs < debounceMs) {
    throw new Error(
      "The automatic synchronization maximum wait must be at least the delay.",
    );
  }
  const now = options.now ?? (() => Date.now());
  const setTimer =
    options.setTimeout ??
    ((handler: () => void, ms: number) => globalThis.setTimeout(handler, ms));
  const clearTimer =
    options.clearTimeout ??
    ((handle: unknown) =>
      globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>));
  const onError =
    options.onError ??
    (() => {
      console.warn("TrueLingo automatic synchronization failed.");
    });

  let unsubscribe: (() => void) | undefined;
  let run: AutoSyncRunner | undefined;
  let timer: unknown;
  let firstDirtyAt: number | undefined;
  let dirty = false;
  let active: Promise<void> | undefined;

  function cancelTimer(): void {
    if (timer !== undefined) {
      clearTimer(timer);
      timer = undefined;
    }
  }

  function resetDirty(): void {
    dirty = false;
    firstDirtyAt = undefined;
  }

  function schedule(): void {
    if (run === undefined || active !== undefined) {
      return;
    }
    cancelTimer();
    const waited = now() - (firstDirtyAt ?? now());
    const delay = Math.max(0, Math.min(debounceMs, maxWaitMs - waited));
    timer = setTimer(() => {
      timer = undefined;
      void execute();
    }, delay);
  }

  async function execute(): Promise<void> {
    if (run === undefined || active !== undefined || !dirty) {
      return;
    }
    const task = run;
    resetDirty();
    active = (async () => {
      try {
        await task();
      } catch (error) {
        onError(error);
      } finally {
        active = undefined;
        if (dirty) {
          schedule();
        }
      }
    })();
    await active;
  }

  const controller: AutoSyncController = {
    configure(next) {
      run = next;
      if (next === undefined) {
        resetDirty();
        cancelTimer();
        return;
      }
      if (dirty) {
        schedule();
      }
    },

    markDirty() {
      if (run === undefined) {
        return;
      }
      if (!dirty) {
        firstDirtyAt = now();
      }
      dirty = true;
      if (active === undefined) {
        schedule();
      }
    },

    async flush() {
      if (run === undefined) {
        return;
      }
      // Let any in-flight run finish, then run the remaining work. Bounded so a
      // stream of changes during hide cannot keep the page alive.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (active !== undefined) {
          await active;
        }
        cancelTimer();
        if (!dirty) {
          return;
        }
        await execute();
      }
    },

    stop() {
      run = undefined;
      resetDirty();
      cancelTimer();
      unsubscribe?.();
      unsubscribe = undefined;
    },

    isScheduled() {
      return timer !== undefined;
    },

    isRunning() {
      return active !== undefined;
    },

    isArmed() {
      return run !== undefined;
    },
  };

  unsubscribe = subscribeStorageChanges(options.storage, (stores) => {
    if (stores.some((store) => SYNCABLE_STORES.has(store))) {
      controller.markDirty();
    }
  });

  return controller;
}

let current: AutoSyncController | undefined;

export function initializeAutoSync(
  options: AutoSyncOptions,
): AutoSyncController {
  current?.stop();
  current = createAutoSync(options);
  return current;
}

export function configureAutoSync(run: AutoSyncRunner | undefined): void {
  current?.configure(run);
}

export function isAutoSyncArmed(): boolean {
  return current?.isArmed() ?? false;
}

export function flushAutoSync(): Promise<void> {
  return current?.flush() ?? Promise.resolve();
}
