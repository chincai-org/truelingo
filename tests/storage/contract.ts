import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  type MediaAssetRecord,
  STORE_NAMES,
  type StorageAdapter,
  type StoreName,
  type StoreRecordMap,
} from "../../src/storage/types";
import { recordFor } from "./fixtures";

async function expectStoredRecord<K extends StoreName>(
  adapter: StorageAdapter,
  store: K,
  expected: StoreRecordMap[K],
): Promise<void> {
  const actual = await adapter.get(store, expected.id);
  expect(actual).toBeDefined();

  if (store === "mediaAssets") {
    const media = actual as unknown as MediaAssetRecord;
    const expectedMedia = expected as unknown as MediaAssetRecord;
    expect(media.blob).toBeInstanceOf(Blob);
    expect(media.blob.type).toBe(expectedMedia.blob.type);
    expect(await media.blob.text()).toBe(await expectedMedia.blob.text());
    expect(media.id).toBe(expectedMedia.id);
    expect(media.packId).toBe(expectedMedia.packId);
    expect(media.mimeType).toBe(expectedMedia.mimeType);
    expect(media.createdAt).toBe(expectedMedia.createdAt);
    expect(media.updatedAt).toBe(expectedMedia.updatedAt);
    return;
  }

  expect(actual).toEqual(expected);
}

export function describeStorageContract(
  name: string,
  createAdapter: () => Promise<StorageAdapter>,
): void {
  describe(name, () => {
    let adapter: StorageAdapter;

    beforeEach(async () => {
      adapter = await createAdapter();
      await adapter.initialize();
    });

    afterEach(() => {
      adapter.close();
    });

    for (const store of STORE_NAMES) {
      it(`creates, reads, updates, and deletes ${store} records`, async () => {
        const first = recordFor(store, `id-${store}`, 1);
        await adapter.put(store, first);
        await expectStoredRecord(adapter, store, first);

        const second = recordFor(store, first.id, 2);
        await adapter.put(store, second);
        await expectStoredRecord(adapter, store, second);
        expect(await adapter.count(store)).toBe(1);

        const all = await adapter.getAll(store);
        expect(all).toHaveLength(1);
        expect(all[0]?.id).toBe(second.id);

        await adapter.delete(store, first.id);
        expect(await adapter.get(store, first.id)).toBeUndefined();
        expect(await adapter.count(store)).toBe(0);
        expect(await adapter.getAll(store)).toEqual([]);
      });
    }

    it("returns undefined for a missing record", async () => {
      expect(await adapter.get("studySets", "missing")).toBeUndefined();
    });

    it("clears one store without touching others", async () => {
      await adapter.put("studySets", recordFor("studySets", "set"));
      await adapter.put("notes", recordFor("notes", "note"));

      await adapter.clear("studySets");

      expect(await adapter.count("studySets")).toBe(0);
      expect(await adapter.count("notes")).toBe(1);
    });

    it("writes multiple stores and upserts records", async () => {
      const existing = recordFor("studySets", "existing");
      await adapter.put("studySets", existing);

      await adapter.writeAll({
        studySets: [
          recordFor("studySets", "existing", 2),
          recordFor("studySets", "added"),
        ],
        notes: [recordFor("notes", "note")],
      });

      expect(await adapter.count("studySets")).toBe(2);
      expect(await adapter.count("notes")).toBe(1);
      await expectStoredRecord(
        adapter,
        "studySets",
        recordFor("studySets", "existing", 2),
      );
    });

    it("replaces only the stores included in a write", async () => {
      await adapter.put("studySets", recordFor("studySets", "drop"));
      await adapter.put("notes", recordFor("notes", "keep"));

      await adapter.writeAll(
        { studySets: [recordFor("studySets", "replacement")] },
        { replace: true },
      );

      expect(await adapter.getAll("studySets")).toEqual([
        recordFor("studySets", "replacement"),
      ]);
      expect(await adapter.count("notes")).toBe(1);
    });

    it("skips a guarded record whose revision changed", async () => {
      await adapter.put("studySets", {
        ...recordFor("studySets", "kept"),
        sync: { status: "pending", revision: 0 },
      });
      await adapter.put("studySets", {
        ...recordFor("studySets", "changed"),
        sync: { status: "pending", revision: 0 },
      });
      await adapter.put("studySets", {
        ...recordFor("studySets", "changed", 2),
        sync: { status: "pending", revision: 1 },
      });

      await adapter.writeAll(
        {
          studySets: [
            {
              ...recordFor("studySets", "kept", 2),
              sync: { status: "synced", revision: 0 },
            },
            {
              ...recordFor("studySets", "changed", 2),
              sync: { status: "synced", revision: 0 },
            },
          ],
        },
        { expectedRevisions: { "studySets:kept": 0, "studySets:changed": 0 } },
      );

      await expectStoredRecord(adapter, "studySets", {
        ...recordFor("studySets", "kept", 2),
        sync: { status: "synced", revision: 0 },
      });
      // The concurrent edit stays pending instead of being overwritten.
      await expectStoredRecord(adapter, "studySets", {
        ...recordFor("studySets", "changed", 2),
        sync: { status: "pending", revision: 1 },
      });
    });

    it("treats a missing guarded record as revision -1", async () => {
      await adapter.writeAll(
        { notes: [recordFor("notes", "absent")] },
        { expectedRevisions: { "notes:absent": -1 } },
      );
      expect(await adapter.count("notes")).toBe(1);
    });

    it("rejects records without a usable ID", async () => {
      await expect(
        adapter.put("studySets", {
          id: "",
        } as unknown as StoreRecordMap["studySets"]),
      ).rejects.toThrow(/non-empty string ID/);
      expect(await adapter.count("studySets")).toBe(0);
    });

    it("validates every record before writing any store", async () => {
      await adapter.put("studySets", recordFor("studySets", "existing"));

      await expect(
        adapter.writeAll({
          studySets: [recordFor("studySets", "valid")],
          notes: [{ id: "" } as StoreRecordMap["notes"]],
        }),
      ).rejects.toThrow(/non-empty string ID/);

      expect(await adapter.getAll("studySets")).toEqual([
        recordFor("studySets", "existing"),
      ]);
      expect(await adapter.count("notes")).toBe(0);
    });
  });
}
