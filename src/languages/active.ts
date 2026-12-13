import { pendingSyncMetadata } from "../storage/sync";
import type { StorageAdapter } from "../storage/types";

/** Stored under the existing `settings` store, so no schema change is needed. */
export const ACTIVE_LANGUAGE_KEY = "active-language";

export interface ActiveLanguageStore {
  get(): Promise<string | undefined>;
  set(languageId: string): Promise<void>;
}

export function createActiveLanguageStore(
  storage: StorageAdapter,
  now: () => Date = () => new Date(),
): ActiveLanguageStore {
  return {
    async get() {
      const record = await storage.get("settings", ACTIVE_LANGUAGE_KEY);
      const value = record?.value;
      return typeof value === "string" && value.length > 0 ? value : undefined;
    },
    async set(languageId) {
      const existing = await storage.get("settings", ACTIVE_LANGUAGE_KEY);
      await storage.put("settings", {
        id: ACTIVE_LANGUAGE_KEY,
        value: languageId,
        sync: pendingSyncMetadata(existing?.sync),
        updatedAt: now().toISOString(),
      });
    },
  };
}
