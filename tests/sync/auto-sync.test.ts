import { describe, expect, it, vi } from "vitest";
import { createObservableStorage } from "../../src/storage/changes";
import { createMemoryAdapter } from "../../src/storage/memory";
import type { ProgressRecord, SyncStateRecord } from "../../src/storage/types";
import {
  AUTO_SYNC_DEBOUNCE_MS,
  AUTO_SYNC_MAX_WAIT_MS,
  type AutoSyncOptions,
  createAutoSync,
} from "../../src/sync/auto-sync";

const STAMP = "2026-12-13T00:00:00.000Z";

function progress(id: string): ProgressRecord {
  return {
    id,
    studySetId: "set",
    itemId: "item",
    status: "correct",
    dueAt: null,
    intervalDays: 1,
    easeFactor: 2.5,
    repetitions: 1,
    lapses: 0,
    deferredNextSession: false,
    lastReviewedAt: STAMP,
    updatedAt: STAMP,
  };
}

function syncState(id: string): SyncStateRecord {
  return { id, deviceId: "device", createdAt: STAMP, updatedAt: STAMP };
}

function controlledTimers() {
  let handler: (() => void) | undefined;
  const scheduled: number[] = [];
  const cleared: unknown[] = [];
  return {
    timers: {
      setTimeout: (next: () => void, ms: number): unknown => {
        handler = next;
        scheduled.push(ms);
        return scheduled.length;
      },
      clearTimeout: (handle: unknown): void => {
        cleared.push(handle);
        handler = undefined;
      },
    },
    scheduled,
    cleared,
    fire: (): void => {
      const next = handler;
      handler = undefined;
      next?.();
    },
    hasHandler: (): boolean => handler !== undefined,
  };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function settle(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

function setup(extra: Partial<AutoSyncOptions> = {}) {
  const storage = createObservableStorage(createMemoryAdapter());
  const control = controlledTimers();
  let clock = 0;
  const auto = createAutoSync({
    storage,
    debounceMs: 1_000,
    maxWaitMs: 5_000,
    now: () => clock,
    ...control.timers,
    ...extra,
  });
  return {
    storage,
    control,
    auto,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe("automatic synchronization", () => {
  it("coalesces a burst of changes into one delayed run", async () => {
    const { storage, control, auto } = setup();
    const run = vi.fn(async () => undefined);
    auto.configure(run);

    await storage.put("progress", progress("p1"));
    await storage.put("progress", progress("p2"));
    expect(control.hasHandler()).toBe(true);
    expect(control.scheduled).toEqual([1_000, 1_000]);
    expect(run).not.toHaveBeenCalled();

    control.fire();
    await settle();

    expect(run).toHaveBeenCalledTimes(1);
    expect(auto.isScheduled()).toBe(false);
  });

  it("ignores stores that are not synchronized", async () => {
    const { storage, control, auto } = setup();
    auto.configure(async () => undefined);

    await storage.put("syncState", syncState("install"));

    expect(control.hasHandler()).toBe(false);
  });

  it("ignores changes made before a run is configured", async () => {
    const { storage, control, auto } = setup();

    await storage.put("progress", progress("p1"));
    expect(control.hasHandler()).toBe(false);

    const run = vi.fn(async () => undefined);
    auto.configure(run);
    expect(control.hasHandler()).toBe(false);

    await storage.put("progress", progress("p2"));
    expect(control.hasHandler()).toBe(true);

    control.fire();
    await settle();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("runs at the maximum wait under continuous activity", async () => {
    const { storage, control, auto, advance } = setup();
    auto.configure(async () => undefined);

    await storage.put("progress", progress("p1"));
    advance(4_000);
    await storage.put("progress", progress("p2"));
    advance(500);
    await storage.put("progress", progress("p3"));
    advance(500);
    await storage.put("progress", progress("p4"));

    expect(control.scheduled).toEqual([1_000, 1_000, 500, 0]);
  });

  it("schedules one follow-up for changes made during a run", async () => {
    const { storage, control, auto } = setup();
    const pending = deferred();
    const run = vi.fn(() => pending.promise);
    auto.configure(run);

    await storage.put("progress", progress("p1"));
    control.fire();
    await settle();
    expect(run).toHaveBeenCalledTimes(1);
    expect(auto.isRunning()).toBe(true);

    await storage.put("progress", progress("p2"));
    expect(control.hasHandler()).toBe(false);

    pending.resolve();
    await settle();
    expect(control.hasHandler()).toBe(true);

    control.fire();
    await settle();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("flushes pending changes immediately on demand", async () => {
    const { storage, control, auto } = setup();
    const run = vi.fn(async () => undefined);
    auto.configure(run);

    await storage.put("progress", progress("p1"));
    await auto.flush();

    expect(run).toHaveBeenCalledTimes(1);
    expect(control.hasHandler()).toBe(false);
    expect(auto.isRunning()).toBe(false);
  });

  it("reports errors and keeps accepting changes", async () => {
    const onError = vi.fn();
    const { storage, control, auto } = setup({ onError });
    const error = new Error("offline");
    const run = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValue(undefined);
    auto.configure(run);

    await storage.put("progress", progress("p1"));
    control.fire();
    await settle();
    expect(onError).toHaveBeenCalledWith(error);

    await storage.put("progress", progress("p2"));
    expect(control.hasHandler()).toBe(true);
  });

  it("disarms when the run is cleared", async () => {
    const { storage, control, auto } = setup();
    auto.configure(async () => undefined);
    await storage.put("progress", progress("p1"));
    expect(control.hasHandler()).toBe(true);

    auto.configure(undefined);
    expect(control.hasHandler()).toBe(false);

    await storage.put("progress", progress("p2"));
    expect(control.hasHandler()).toBe(false);
  });

  it("stops listening after stop()", async () => {
    const { storage, control, auto } = setup();
    auto.configure(async () => undefined);
    auto.stop();

    await storage.put("progress", progress("p1"));
    expect(control.hasHandler()).toBe(false);
  });

  it("tracks whether a run is armed", () => {
    const { auto } = setup();
    expect(auto.isArmed()).toBe(false);
    auto.configure(async () => undefined);
    expect(auto.isArmed()).toBe(true);
    auto.configure(undefined);
    expect(auto.isArmed()).toBe(false);
  });

  it("uses conservative defaults", () => {
    expect(AUTO_SYNC_DEBOUNCE_MS).toBe(30_000);
    expect(AUTO_SYNC_MAX_WAIT_MS).toBeGreaterThanOrEqual(AUTO_SYNC_DEBOUNCE_MS);
    expect(() =>
      createAutoSync({
        storage: createObservableStorage(createMemoryAdapter()),
        debounceMs: 0,
      }),
    ).toThrow(/positive/i);
    expect(() =>
      createAutoSync({
        storage: createObservableStorage(createMemoryAdapter()),
        debounceMs: 5_000,
        maxWaitMs: 1_000,
      }),
    ).toThrow(/maximum wait/i);
  });
});
