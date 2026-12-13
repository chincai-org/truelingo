import { describe, expect, it } from "vitest";
import {
  type PreparedCollectionImport,
  serializeCollectionFile,
} from "../../src/content/import";
import {
  createContentManager,
  loadStoredContent,
} from "../../src/content/import/manager";
import {
  type PreparedPackImport,
  parsePackZip,
} from "../../src/content/import/pack";
import { createContentRegistry } from "../../src/content/registry";
import type { ContentCollection } from "../../src/content/types";
import { createMemoryAdapter } from "../../src/storage/memory";
import type {
  CustomCollectionRecord,
  CustomItemRecord,
  StorageAdapter,
} from "../../src/storage/types";
import { DEFAULT_STUDY_SETTINGS } from "../../src/study/types";

const NOW = "2026-05-01T00:00:00.000Z";

function collection(
  id = "custom-words",
  name = "Custom words",
  itemId = "custom-words:0001",
): ContentCollection {
  return {
    id,
    languageId: "ja",
    category: "vocabulary",
    name,
    source: "imported",
    version: "1.0.0",
    license: "CC-BY-4.0",
    attribution: "Example author",
    items: [
      {
        id: itemId,
        languageId: "ja",
        type: "vocabulary",
        collectionId: id,
        tags: ["imported"],
        data: {
          word: "猫",
          reading: "ねこ",
          readings: ["ねこ"],
          meanings: ["cat"],
        },
      },
    ],
  };
}

function preparedCollection(value = collection()): PreparedCollectionImport {
  return { kind: "collection", collection: value, assets: [] };
}

function preparedPack(
  version = "1.0.0",
  collectionId = "pack-words",
): PreparedPackImport {
  const packCollection = collection(
    collectionId,
    "Pack words",
    `${collectionId}:0001`,
  );
  return {
    kind: "pack",
    pack: {
      id: "example-pack",
      name: "Example pack",
      version,
      license: "CC-BY-SA-4.0",
      attribution: "Example author",
      description: "A test pack",
    },
    collections: [packCollection],
    assets: [
      {
        path: "media/cat.png",
        kind: "image",
        mimeType: "image/png",
        blob: new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }),
      },
    ],
  };
}

function linkedPack(): PreparedPackImport {
  const first = collection("pack-first", "First", "pack-first:0001");
  const second = collection("pack-second", "Second", "pack-second:0001");
  const linkedSecond: ContentCollection = {
    ...second,
    items: second.items.map((item) => ({
      ...item,
      relatedItemIds: ["pack-first:0001"],
    })),
  };
  return {
    kind: "pack",
    pack: {
      id: "linked-pack",
      name: "Linked pack",
      version: "1.0.0",
      license: "CC-BY-4.0",
    },
    collections: [first, linkedSecond],
    assets: [],
  };
}

function managerFor(
  adapter: StorageAdapter,
  registry = createContentRegistry(),
) {
  let copy = 0;
  return {
    registry,
    manager: createContentManager(adapter, registry, {
      now: () => new Date(NOW),
      createId: (prefix) => {
        copy += 1;
        return `${prefix}_test_${copy}`;
      },
    }),
  };
}

async function studySetFor(
  adapter: StorageAdapter,
  collectionIds: readonly string[],
): Promise<string> {
  const id = "study-set-1";
  await adapter.put("studySets", {
    id,
    name: "Existing set",
    collectionIds,
    settings: DEFAULT_STUDY_SETTINGS,
    createdAt: NOW,
    updatedAt: NOW,
  });
  return id;
}

describe("collection installation", () => {
  it("previews, installs, and reads a new collection", async () => {
    const adapter = createMemoryAdapter();
    const { manager, registry } = managerFor(adapter);
    const prepared = preparedCollection();

    const preview = await manager.preview(prepared);
    expect(preview.collections[0]?.conflict).toBe("none");

    const result = await manager.install(prepared, "replace");

    expect(result.installedCollectionIds).toEqual(["custom-words"]);
    expect(registry.getItem("custom-words:0001")?.collectionId).toBe(
      "custom-words",
    );
    expect(await adapter.count("customCollections")).toBe(1);
    expect(await adapter.count("customItems")).toBe(1);
    expect(
      (await adapter.get("customCollections", "custom-words"))?.sync,
    ).toEqual({ status: "pending", revision: 0 });
    expect(
      (await adapter.get("customItems", "custom-words:0001"))?.sync,
    ).toEqual({ status: "pending", revision: 0 });
  });

  it("skips an existing collection without changing it", async () => {
    const adapter = createMemoryAdapter();
    const { manager, registry } = managerFor(adapter);
    await manager.install(preparedCollection(), "replace");

    const result = await manager.install(
      preparedCollection(collection("custom-words", "Renamed")),
      "skip",
    );

    expect(result.skippedCollectionIds).toEqual(["custom-words"]);
    expect(registry.get("custom-words")?.name).toBe("Custom words");
    expect(await adapter.count("customCollections")).toBe(1);
  });

  it("replaces an imported collection", async () => {
    const adapter = createMemoryAdapter();
    const { manager, registry } = managerFor(adapter);
    await manager.install(preparedCollection(), "replace");

    const result = await manager.install(
      preparedCollection(collection("custom-words", "Renamed")),
      "replace",
    );

    expect(result.replacedCollectionIds).toEqual(["custom-words"]);
    expect(registry.get("custom-words")?.name).toBe("Renamed");
    expect(await adapter.count("customItems")).toBe(1);
  });

  it("copies an existing collection with new IDs", async () => {
    const adapter = createMemoryAdapter();
    const { manager, registry } = managerFor(adapter);
    await manager.install(preparedCollection(), "replace");

    const result = await manager.install(
      preparedCollection(collection("custom-words", "Custom words copy")),
      "copy",
    );

    expect(result.copiedCollections).toHaveLength(1);
    const copy = result.copiedCollections[0];
    expect(copy?.to).not.toBe("custom-words");
    expect(registry.get("custom-words")).toBeDefined();
    expect(registry.get(copy?.to ?? "")).toBeDefined();
    expect(await adapter.count("customCollections")).toBe(2);
    expect(await adapter.count("customItems")).toBe(2);
  });

  it("rewrites cross-collection related IDs when copying a pack", async () => {
    const adapter = createMemoryAdapter();
    const { manager, registry } = managerFor(adapter);
    await manager.install(linkedPack(), "replace");

    const result = await manager.install(linkedPack(), "copy");
    const firstCopy = result.copiedCollections.find(
      (entry) => entry.from === "pack-first",
    );
    const secondCopy = result.copiedCollections.find(
      (entry) => entry.from === "pack-second",
    );
    const copiedFirstItem = registry.get(firstCopy?.to ?? "")?.items[0];
    const copiedSecondItem = registry.get(secondCopy?.to ?? "")?.items[0];

    expect(copiedFirstItem).toBeDefined();
    expect(copiedSecondItem?.relatedItemIds).toEqual([copiedFirstItem?.id]);
    expect(registry.getItem("pack-second:0001")?.relatedItemIds).toEqual([
      "pack-first:0001",
    ]);
  });

  it("refuses to replace built-in content", async () => {
    const adapter = createMemoryAdapter();
    const registry = createContentRegistry();
    registry.register(collection("built-in", "Built in", "built-in:0001"));
    const { manager } = managerFor(adapter, registry);

    await expect(
      manager.install(preparedCollection(collection("built-in")), "replace"),
    ).rejects.toThrow(/built in/);
    expect(await adapter.count("customCollections")).toBe(0);
  });

  it("rejects a globally duplicate item ID before writing", async () => {
    const adapter = createMemoryAdapter();
    const { manager } = managerFor(adapter);
    await manager.install(preparedCollection(), "replace");

    await expect(
      manager.install(
        preparedCollection(
          collection("other-collection", "Other", "custom-words:0001"),
        ),
        "replace",
      ),
    ).rejects.toThrow(/already registered/);

    expect(await adapter.count("customCollections")).toBe(1);
    expect(await adapter.get("customCollections", "other-collection")).toBe(
      undefined,
    );
  });

  it("loads stored collections and ignores disabled ones", async () => {
    const adapter = createMemoryAdapter();
    const { manager } = managerFor(adapter);
    await manager.install(preparedCollection(), "replace");
    await manager.setCollectionEnabled("custom-words", false);

    const registry = createContentRegistry();
    const failures = await loadStoredContent(adapter, registry);

    expect(failures).toEqual([]);
    expect(registry.get("custom-words")).toBeUndefined();

    await manager.setCollectionEnabled("custom-words", true);
    expect(registry.get("custom-words")).toBeUndefined();
    const reloaded = createContentRegistry();
    await loadStoredContent(adapter, reloaded);
    expect(reloaded.get("custom-words")).toBeDefined();
  });

  it("reports corrupted stored collections instead of registering them", async () => {
    const adapter = createMemoryAdapter();
    const collectionRecord: CustomCollectionRecord = {
      id: "broken",
      name: "Broken",
      languageId: "ja",
      category: "vocabulary",
      version: "1.0.0",
      source: "imported",
      createdAt: NOW,
      updatedAt: NOW,
    };
    const itemRecord: CustomItemRecord = {
      id: "broken:0001",
      collectionId: "broken",
      languageId: "ja",
      type: "vocabulary",
      data: { word: "猫" },
      createdAt: NOW,
      updatedAt: NOW,
    };
    await adapter.put("customCollections", collectionRecord);
    await adapter.put("customItems", itemRecord);
    const registry = createContentRegistry();

    const failures = await loadStoredContent(adapter, registry);

    expect(failures).toHaveLength(1);
    expect(registry.get("broken")).toBeUndefined();
  });

  it("restores stored examples that used the removed japanese key", async () => {
    const adapter = createMemoryAdapter();
    const collectionRecord: CustomCollectionRecord = {
      id: "legacy-examples",
      name: "Legacy examples",
      languageId: "ja",
      category: "vocabulary",
      version: "1.0.0",
      source: "imported",
      createdAt: NOW,
      updatedAt: NOW,
    };
    const itemRecord: CustomItemRecord = {
      id: "legacy-examples:0001",
      collectionId: "legacy-examples",
      languageId: "ja",
      type: "vocabulary",
      data: {
        word: "学生",
        readings: ["がくせい"],
        meanings: ["student"],
        examples: [
          { japanese: "私は学生です。", translation: "I am a student." },
          {
            japanese: "学生です。",
            text: "学生です。",
            translation: "It is a student.",
          },
        ],
      },
      createdAt: NOW,
      updatedAt: NOW,
    };
    await adapter.put("customCollections", collectionRecord);
    await adapter.put("customItems", itemRecord);
    const registry = createContentRegistry();

    const failures = await loadStoredContent(adapter, registry);

    expect(failures).toEqual([]);
    const collection = registry.get("legacy-examples");
    const item = collection?.items[0];
    if (item === undefined || item.type !== "vocabulary") {
      throw new Error("The stored vocabulary item was not restored.");
    }
    expect(item.data.examples).toEqual([
      { text: "私は学生です。", translation: "I am a student." },
      { text: "学生です。", translation: "It is a student." },
    ]);
  });

  it("keeps progress-bearing study sets when a collection is removed", async () => {
    const adapter = createMemoryAdapter();
    const { manager } = managerFor(adapter);
    await manager.install(preparedCollection(), "replace");
    const studySetId = await studySetFor(adapter, ["custom-words"]);

    const result = await manager.removeCollection("custom-words");

    expect(result.affectedStudySetIds).toEqual([studySetId]);
    expect(await adapter.get("studySets", studySetId)).toBeDefined();
    expect(await adapter.count("customCollections")).toBe(0);
  });

  it("does not delete pack media whose pack ID matches the removed collection", async () => {
    const adapter = createMemoryAdapter();
    const { manager } = managerFor(adapter);
    await manager.install(
      preparedCollection(collection("shared-id")),
      "replace",
    );
    await adapter.put("mediaAssets", {
      id: "shared-id:media/cat.png",
      packId: "shared-id",
      path: "media/cat.png",
      kind: "image",
      mimeType: "image/png",
      blob: new Blob([new Uint8Array([1])], { type: "image/png" }),
      createdAt: NOW,
      updatedAt: NOW,
    });

    await manager.removeCollection("shared-id");

    expect(await adapter.count("mediaAssets")).toBe(1);
  });
});

describe("pack installation and export", () => {
  it("stores metadata and media, then removes the whole pack", async () => {
    const adapter = createMemoryAdapter();
    const { manager, registry } = managerFor(adapter);
    const studySetId = await studySetFor(adapter, ["pack-words"]);

    const result = await manager.install(preparedPack(), "replace");
    expect(result.packId).toBe("example-pack");
    expect(registry.get("pack-words")).toBeDefined();
    expect(await adapter.count("installedPacks")).toBe(1);
    expect(await adapter.count("mediaAssets")).toBe(1);

    const packs = await manager.listPacks();
    expect(packs[0]?.collectionIds).toEqual(["pack-words"]);
    expect(packs[0]?.license).toBe("CC-BY-SA-4.0");
    expect(packs[0]?.sync).toEqual({ status: "pending", revision: 0 });

    const removed = await manager.removePack("example-pack");
    expect(removed.removedCollectionIds).toEqual(["pack-words"]);
    expect(removed.affectedStudySetIds).toEqual([studySetId]);
    expect(registry.get("pack-words")).toBeUndefined();
    expect(await adapter.count("installedPacks")).toBe(0);
    expect(await adapter.count("mediaAssets")).toBe(0);
    expect(await adapter.get("studySets", studySetId)).toBeDefined();
  });

  it("replaces an installed pack and drops content it no longer contains", async () => {
    const adapter = createMemoryAdapter();
    const { manager, registry } = managerFor(adapter);
    await manager.install(preparedPack("1.0.0", "old-collection"), "replace");

    await manager.install(preparedPack("2.0.0", "new-collection"), "replace");

    expect(registry.get("old-collection")).toBeUndefined();
    expect(registry.get("new-collection")).toBeDefined();
    const packs = await manager.listPacks();
    expect(packs[0]?.version).toBe("2.0.0");
    expect(packs[0]?.collectionIds).toEqual(["new-collection"]);
    expect(await adapter.count("mediaAssets")).toBe(1);
  });

  it("compresses compressible media but exports the original bytes", async () => {
    const adapter = createMemoryAdapter();
    const { manager } = managerFor(adapter);
    const text = "pronunciation notes ".repeat(400);
    const asset = {
      path: "notes.txt",
      kind: "other" as const,
      mimeType: "text/plain",
      blob: new Blob([text], { type: "text/plain" }),
    };
    await manager.install({ ...preparedPack(), assets: [asset] }, "replace");

    const record = await adapter.get("mediaAssets", "example-pack:notes.txt");
    expect(record?.compression).toBe("gzip");
    expect(record?.blob.size ?? 0).toBeLessThan(asset.blob.size);

    const exported = await manager.exportPackZip("example-pack");
    const parsed = await parsePackZip(exported.bytes);
    expect(await parsed.assets[0]?.blob.text()).toBe(text);
  });

  it("exports a pack that parses back to the same content", async () => {
    const adapter = createMemoryAdapter();
    const { manager } = managerFor(adapter);
    await manager.install(preparedPack(), "replace");

    const exported = await manager.exportPackZip("example-pack");
    const parsed = await parsePackZip(exported.bytes);

    expect(exported.fileName).toBe("example-pack.zip");
    expect(parsed.pack.id).toBe("example-pack");
    expect(parsed.collections[0]?.items[0]?.id).toBe("pack-words:0001");
    expect(await parsed.assets[0]?.blob.text()).toBe("\u0001\u0002\u0003");
  });

  it("exports an individual collection JSON file", async () => {
    const adapter = createMemoryAdapter();
    const { manager } = managerFor(adapter);
    await manager.install(preparedCollection(), "replace");

    const exported = await manager.exportCollectionJson("custom-words");
    const parsed = JSON.parse(exported.text) as {
      format: string;
      collection: ContentCollection;
    };

    expect(exported.fileName).toBe("custom-words.json");
    expect(parsed.format).toBe("truelingo-collection");
    expect(parsed.collection.id).toBe("custom-words");
    expect(serializeCollectionFile(parsed.collection)).toContain(
      "truelingo-collection",
    );
  });
});
