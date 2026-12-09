import { describe, expect, it, vi } from "vitest";
import { createMediaResolver } from "../../src/media/resolve";
import { compressBlobForStorage } from "../../src/storage/compression";
import { createMemoryAdapter } from "../../src/storage/memory";
import type {
  CustomCollectionRecord,
  MediaAssetRecord,
} from "../../src/storage/types";

function asset(
  id: string,
  path: string,
  collectionId?: string,
): MediaAssetRecord {
  return {
    id,
    ...(collectionId === undefined ? {} : { collectionId }),
    path,
    kind: "audio",
    mimeType: "audio/mpeg",
    blob: new Blob(["audio"], { type: "audio/mpeg" }),
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function collection(id: string, packId: string): CustomCollectionRecord {
  return {
    id,
    packId,
    name: id,
    languageId: "ja",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function setup(records: readonly MediaAssetRecord[] = []) {
  const storage = createMemoryAdapter();
  const createObjectUrl = vi.fn(
    (blob: Blob) => `blob:test-${blob.size}-${Math.random()}`,
  );
  const revokeObjectUrl = vi.fn();
  const resolver = createMediaResolver({
    storage,
    baseUri: () => "https://example.test/apps/truelingo/",
    createObjectUrl,
    revokeObjectUrl,
  });
  return { storage, resolver, createObjectUrl, revokeObjectUrl, records };
}

describe("media resolver", () => {
  it("maps built-in media to a base-relative public URL", async () => {
    const { resolver } = setup();

    const url = await resolver.resolve(
      { path: "media/kanjivg/065e5.svg", kind: "image" },
      "ja-kanji-foundation",
    );

    expect(url).toBe(
      "https://example.test/apps/truelingo/media/kanjivg/065e5.svg",
    );
  });

  it("uses stored blobs for imported media and caches the object URL", async () => {
    const { storage, resolver, createObjectUrl } = setup();
    await storage.put("mediaAssets", asset("pack:a.mp3", "a.mp3", "imported"));

    const first = await resolver.resolve(
      { path: "a.mp3", kind: "audio" },
      "imported",
    );
    const second = await resolver.resolve(
      { path: "a.mp3", kind: "audio" },
      "imported",
    );

    expect(first).toMatch(/^blob:test-/);
    expect(second).toBe(first);
    expect(createObjectUrl).toHaveBeenCalledTimes(1);
  });

  it("creates object URLs only for media that is resolved", async () => {
    const { storage, resolver, createObjectUrl } = setup();
    await storage.writeAll({
      mediaAssets: [
        asset("pack:a.mp3", "a.mp3", "imported"),
        asset("pack:b.mp3", "b.mp3", "imported"),
      ],
    });

    await resolver.resolve({ path: "a.mp3", kind: "audio" }, "imported");

    expect(createObjectUrl).toHaveBeenCalledTimes(1);
  });

  it("decompresses stored gzip media before exposing an object URL", async () => {
    const { storage, resolver, createObjectUrl } = setup();
    const original = new Blob(["repeated pronunciation ".repeat(200)], {
      type: "text/plain",
    });
    const prepared = await compressBlobForStorage(original);
    expect(prepared.compression).toBe("gzip");
    await storage.put("mediaAssets", {
      ...asset("pack:notes.txt", "notes.txt", "imported"),
      mimeType: "text/plain",
      compression: "gzip",
      blob: prepared.blob,
    });

    const url = await resolver.resolve(
      { path: "notes.txt", kind: "other" },
      "imported",
    );

    expect(url).toMatch(/^blob:test-/);
    const resolvedBlob = createObjectUrl.mock.calls[0]?.[0];
    expect(resolvedBlob?.type).toBe("text/plain");
    expect(await resolvedBlob?.text()).toBe(await original.text());
  });

  it("prefers an asset owned by the requesting collection", async () => {
    const { storage, resolver, createObjectUrl } = setup();
    await storage.put(
      "mediaAssets",
      asset("one:shared.mp3", "shared.mp3", "one"),
    );
    await storage.put(
      "mediaAssets",
      asset("two:shared.mp3", "shared.mp3", "two"),
    );

    await resolver.resolve({ path: "shared.mp3", kind: "audio" }, "one");
    await resolver.resolve({ path: "shared.mp3", kind: "audio" }, "two");

    expect(createObjectUrl).toHaveBeenCalledTimes(2);
  });

  it("does not lend one collection's media to another collection", async () => {
    const { storage, resolver } = setup();
    await storage.put(
      "mediaAssets",
      asset("one:shared.mp3", "shared.mp3", "one"),
    );

    const url = await resolver.resolve(
      { path: "shared.mp3", kind: "audio" },
      "two",
    );

    expect(url).toBe("https://example.test/apps/truelingo/shared.mp3");
  });

  it("picks up media installed after the index was first read", async () => {
    const { storage, resolver, createObjectUrl } = setup();
    await expect(
      resolver.resolve({ path: "late.mp3", kind: "audio" }, "imported"),
    ).resolves.toBe("https://example.test/apps/truelingo/late.mp3");

    await storage.put(
      "mediaAssets",
      asset("pack:late.mp3", "late.mp3", "imported"),
    );
    resolver.invalidate();

    const url = await resolver.resolve(
      { path: "late.mp3", kind: "audio" },
      "imported",
    );
    expect(url).toMatch(/^blob:test-/);
    expect(createObjectUrl).toHaveBeenCalledTimes(1);
  });

  it("matches pack media through the owning collection", async () => {
    const { storage, resolver } = setup();
    await storage.writeAll({
      customCollections: [
        collection("one", "pack-one"),
        collection("two", "pack-two"),
      ],
      mediaAssets: [
        {
          ...asset("pack-one:shared.mp3", "shared.mp3"),
          packId: "pack-one",
        },
        {
          ...asset("pack-two:shared.mp3", "shared.mp3"),
          packId: "pack-two",
        },
      ],
    });

    const first = await resolver.resolve(
      { path: "shared.mp3", kind: "audio" },
      "one",
    );
    const second = await resolver.resolve(
      { path: "shared.mp3", kind: "audio" },
      "two",
    );

    expect(first).toMatch(/^blob:test-/);
    expect(second).toMatch(/^blob:test-/);
    expect(first).not.toBe(second);
  });

  it("revokes object URLs and refuses work after disposal", async () => {
    const { storage, resolver, revokeObjectUrl } = setup();
    await storage.put("mediaAssets", asset("pack:a.mp3", "a.mp3", "imported"));
    const url = await resolver.resolve(
      { path: "a.mp3", kind: "audio" },
      "imported",
    );

    resolver.dispose();

    expect(revokeObjectUrl).toHaveBeenCalledWith(url);
    await expect(
      resolver.resolve({ path: "a.mp3", kind: "audio" }, "imported"),
    ).resolves.toBeUndefined();
  });
});
