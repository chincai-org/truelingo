import { describe, expect, it, vi } from "vitest";
import {
  createObservableStorage,
  subscribeStorageChanges,
  unobserveStorage,
} from "../../src/storage/changes";
import { createMemoryAdapter } from "../../src/storage/memory";
import type { BookmarkRecord, ProgressRecord } from "../../src/storage/types";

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

function bookmark(id: string): BookmarkRecord {
  return { id, itemId: "item", createdAt: STAMP };
}

describe("observable storage", () => {
  it("notifies listeners for successful writes with the touched store", async () => {
    const inner = createMemoryAdapter();
    const storage = createObservableStorage(inner);
    const listener = vi.fn();

    subscribeStorageChanges(storage, listener);

    await storage.put("progress", progress("p1"));
    await storage.delete("progress", "p1");
    await storage.clear("notes");
    await storage.writeAll({ bookmarks: [bookmark("b1")], notes: [] });

    expect(listener.mock.calls).toEqual([
      [["progress"]],
      [["progress"]],
      [["notes"]],
      [["bookmarks", "notes"]],
    ]);
  });

  it("stays silent for reads and failed writes", async () => {
    const inner = createMemoryAdapter();
    const storage = createObservableStorage(inner);
    const listener = vi.fn();
    subscribeStorageChanges(storage, listener);

    await storage.getAll("progress");
    await storage.count("progress");
    await expect(
      storage.put("progress", {} as unknown as ProgressRecord),
    ).rejects.toThrow(TypeError);

    expect(listener).not.toHaveBeenCalled();
  });

  it("stops notifying after unsubscribing", async () => {
    const storage = createObservableStorage(createMemoryAdapter());
    const listener = vi.fn();
    const unsubscribe = subscribeStorageChanges(storage, listener);

    unsubscribe();
    await storage.put("progress", progress("p1"));

    expect(listener).not.toHaveBeenCalled();
  });

  it("keeps one failing listener from breaking the others or the write", async () => {
    const storage = createObservableStorage(createMemoryAdapter());
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const good = vi.fn();
    subscribeStorageChanges(storage, () => {
      throw new Error("listener failed");
    });
    subscribeStorageChanges(storage, good);

    await expect(
      storage.put("progress", progress("p1")),
    ).resolves.toBeUndefined();

    expect(good).toHaveBeenCalledWith(["progress"]);
    warn.mockRestore();
  });

  it("unwraps to the inner adapter and leaves plain adapters unchanged", () => {
    const inner = createMemoryAdapter();
    const observable = createObservableStorage(inner);

    expect(unobserveStorage(observable)).toBe(inner);
    expect(unobserveStorage(inner)).toBe(inner);
  });
});
