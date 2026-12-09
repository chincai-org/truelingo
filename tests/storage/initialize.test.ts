import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { initializeStorage } from "../../src/storage/initialize";
import { recordFor } from "./fixtures";

function nextDatabaseName(): string {
  return `truelingo-init-${Math.random().toString(36).slice(2)}`;
}

describe("initializeStorage", () => {
  it("falls back to memory when IndexedDB is unavailable", async () => {
    const result = await initializeStorage({ indexedDb: undefined });

    expect(result.capability.mode).toBe("memory");
    expect(result.capability.persistent).toBe(false);
    expect(result.capability.detail).toMatch(/in-memory storage/i);
    expect(result.adapter.mode).toBe("memory");
  });

  it("falls back to memory when reading the IndexedDB property throws", async () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      get() {
        throw new Error("Blocked by browser policy.");
      },
    });

    try {
      const result = await initializeStorage();

      expect(result.capability.mode).toBe("memory");
      expect(result.capability.detail).toMatch(/could not be accessed/i);
      expect(result.capability.error).toMatch(/blocked by browser policy/i);
    } finally {
      if (descriptor === undefined) {
        delete (globalThis as { indexedDB?: unknown }).indexedDB;
      } else {
        Object.defineProperty(globalThis, "indexedDB", descriptor);
      }
    }
  });

  it("uses IndexedDB when it opens successfully", async () => {
    const factory = new IDBFactory();
    const result = await initializeStorage({
      indexedDb: factory,
      databaseName: nextDatabaseName(),
    });

    try {
      expect(result.capability.mode).toBe("indexeddb");
      expect(result.capability.persistent).toBe(true);
      expect(result.adapter.mode).toBe("indexeddb");

      const record = recordFor("studySets", "set");
      await result.adapter.put("studySets", record);
      expect(await result.adapter.get("studySets", "set")).toEqual(record);
      expect(await result.adapter.count("settings")).toBe(0);
    } finally {
      result.adapter.close();
    }
  });

  it("reports an open failure and keeps memory storage usable", async () => {
    const factory = {
      open() {
        throw new Error("Storage access denied by browser policy.");
      },
    } as unknown as IDBFactory;

    const result = await initializeStorage({ indexedDb: factory });

    expect(result.capability.mode).toBe("memory");
    expect(result.capability.error).toMatch(/access denied/i);
    expect(result.capability.detail).toMatch(/could not be initialized/i);

    const record = recordFor("notes", "note");
    await result.adapter.put("notes", record);
    expect(await result.adapter.get("notes", "note")).toEqual(record);
  });

  it("times out a database that never responds", async () => {
    const factory = {
      open() {
        return {} as IDBOpenDBRequest;
      },
    } as unknown as IDBFactory;

    const result = await initializeStorage({
      indexedDb: factory,
      timeoutMs: 5,
    });

    expect(result.capability.mode).toBe("memory");
    expect(result.capability.error).toMatch(/did not open within 5 ms/);
  });

  it("does not delete existing data when the schema cannot be opened", async () => {
    const factory = new IDBFactory();
    const databaseName = nextDatabaseName();

    await new Promise<void>((resolve, reject) => {
      const request = factory.open(databaseName, 2);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("legacy");
      };
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
      request.onerror = () => {
        reject(request.error);
      };
    });

    const result = await initializeStorage({
      indexedDb: factory,
      databaseName,
      timeoutMs: 1000,
    });

    expect(result.capability.mode).toBe("memory");
    expect(result.capability.error).toBeDefined();

    const reopened = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(databaseName);
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(request.error);
      };
    });

    expect(reopened.version).toBe(2);
    expect([...reopened.objectStoreNames]).toEqual(["legacy"]);
    reopened.close();
  });
});
