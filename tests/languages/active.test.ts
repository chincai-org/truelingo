import { describe, expect, it } from "vitest";
import {
  ACTIVE_LANGUAGE_KEY,
  createActiveLanguageStore,
} from "../../src/languages/active";
import { createMemoryAdapter } from "../../src/storage/memory";
import type { StorageAdapter } from "../../src/storage/types";

function store(): StorageAdapter {
  return createMemoryAdapter();
}

describe("active language store", () => {
  it("returns undefined before a language is chosen", async () => {
    expect(await createActiveLanguageStore(store()).get()).toBeUndefined();
  });

  it("round-trips a chosen language", async () => {
    const storage = store();
    const active = createActiveLanguageStore(storage);

    await active.set("ru");

    expect(await active.get()).toBe("ru");
    expect(await createActiveLanguageStore(storage).get()).toBe("ru");
  });

  it("stores the choice in the settings store", async () => {
    const storage = store();
    await createActiveLanguageStore(storage, () => new Date(0)).set("ru");

    const record = await storage.get("settings", ACTIVE_LANGUAGE_KEY);
    expect(record?.value).toBe("ru");
    expect(record?.updatedAt).toBe(new Date(0).toISOString());
    expect(record?.sync).toEqual({ status: "pending", revision: 0 });
  });

  it("ignores a non-string stored value", async () => {
    const storage = store();
    await storage.put("settings", {
      id: ACTIVE_LANGUAGE_KEY,
      value: 42,
      updatedAt: new Date(0).toISOString(),
    });

    expect(await createActiveLanguageStore(storage).get()).toBeUndefined();
  });

  it("ignores an empty stored value", async () => {
    const storage = store();
    await storage.put("settings", {
      id: ACTIVE_LANGUAGE_KEY,
      value: "",
      updatedAt: new Date(0).toISOString(),
    });

    expect(await createActiveLanguageStore(storage).get()).toBeUndefined();
  });
});
