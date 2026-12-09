import { describe, expect, it } from "vitest";
import { ContentImportError } from "../../src/content/import/format";
import {
  buildPackZip,
  PACK_FORMAT,
  PACK_FORMAT_VERSION,
  type PreparedPackImport,
  parsePackManifest,
  parsePackZip,
} from "../../src/content/import/pack";
import { createZip } from "../../src/content/import/zip";
import type { ContentCollection } from "../../src/content/types";

const encoder = new TextEncoder();

function collection(withMedia = false): ContentCollection {
  return {
    id: "pack-vocabulary",
    languageId: "ja",
    category: "vocabulary",
    name: "Pack vocabulary",
    source: "imported",
    version: "1.0.0",
    license: "CC-BY-4.0",
    attribution: "Example author",
    items: [
      {
        id: "pack-vocabulary:0001",
        languageId: "ja",
        type: "vocabulary",
        collectionId: "pack-vocabulary",
        tags: ["pack"],
        data: {
          word: "猫",
          reading: "ねこ",
          readings: ["ねこ"],
          meanings: ["cat"],
        },
        ...(withMedia
          ? {
              media: [
                {
                  path: "media/cat.png",
                  kind: "image" as const,
                  mimeType: "image/png",
                  alt: "A cat",
                },
              ],
            }
          : {}),
      },
    ],
  };
}

function manifest(overrides: Record<string, unknown> = {}) {
  return {
    format: PACK_FORMAT,
    formatVersion: PACK_FORMAT_VERSION,
    id: "example-pack",
    name: "Example pack",
    version: "1.0.0",
    license: "CC-BY-4.0",
    attribution: "Example author",
    content: [
      { id: "pack-vocabulary", type: "vocabulary", path: "content/words.json" },
    ],
    assets: [],
    ...overrides,
  };
}

async function errorOf(action: () => Promise<unknown>): Promise<string> {
  try {
    await action();
  } catch (error) {
    if (error instanceof ContentImportError) {
      return error.issues
        .map((issue) => `${issue.path}: ${issue.message}`)
        .join(" ");
    }
    throw error;
  }
  throw new Error("Expected the import to fail.");
}

describe("pack manifest", () => {
  it("accepts a complete manifest", () => {
    const parsed = parsePackManifest(manifest());

    expect(parsed.id).toBe("example-pack");
    expect(parsed.collections).toHaveLength(1);
    expect(parsed.license).toBe("CC-BY-4.0");
  });

  it("requires licensing information", () => {
    expect(() => parsePackManifest(manifest({ license: undefined }))).toThrow(
      /license/,
    );
  });

  it("rejects unsupported versions", () => {
    expect(() => parsePackManifest(manifest({ formatVersion: 99 }))).toThrow(
      /formatVersion/,
    );
  });

  it("rejects duplicate content paths and IDs", () => {
    expect(() =>
      parsePackManifest(
        manifest({
          content: [
            { id: "a", path: "content/a.json" },
            { id: "a", path: "content/a.json" },
          ],
        }),
      ),
    ).toThrow(/duplicate/);
  });

  it("rejects unsafe asset paths and mismatched kinds", () => {
    expect(() =>
      parsePackManifest(
        manifest({ assets: [{ path: "../x.png", type: "image" }] }),
      ),
    ).toThrow(/safe/);
    expect(() =>
      parsePackManifest(
        manifest({ assets: [{ path: "media/x.mp3", type: "image" }] }),
      ),
    ).toThrow(/image/);
    expect(() =>
      parsePackManifest(
        manifest({ assets: [{ path: "pack.json", type: "other" }] }),
      ),
    ).toThrow(/reserved/);
  });
});

describe("pack ZIP parsing", () => {
  it("parses collections and media", async () => {
    const archive = createZip([
      {
        path: "pack.json",
        bytes: encoder.encode(
          JSON.stringify(
            manifest({ assets: [{ path: "media/cat.png", type: "image" }] }),
          ),
        ),
      },
      {
        path: "content/words.json",
        bytes: encoder.encode(JSON.stringify(collection(true))),
      },
      {
        path: "media/cat.png",
        bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
      },
    ]);

    const parsed = await parsePackZip(archive);

    expect(parsed.pack.name).toBe("Example pack");
    expect(parsed.collections).toHaveLength(1);
    expect(parsed.assets).toHaveLength(1);
    expect(parsed.assets[0]?.mimeType).toBe("image/png");
  });

  it("rejects a pack without pack.json", async () => {
    const archive = createZip([
      {
        path: "content/words.json",
        bytes: encoder.encode(JSON.stringify(collection())),
      },
    ]);

    expect(await errorOf(() => parsePackZip(archive))).toContain("pack.json");
  });

  it("rejects a missing collection file", async () => {
    const archive = createZip([
      {
        path: "pack.json",
        bytes: encoder.encode(JSON.stringify(manifest())),
      },
    ]);

    expect(await errorOf(() => parsePackZip(archive))).toContain(
      "missing file",
    );
  });

  it("rejects a collection whose ID does not match the manifest", async () => {
    const archive = createZip([
      {
        path: "pack.json",
        bytes: encoder.encode(
          JSON.stringify(
            manifest({
              content: [
                {
                  id: "different-id",
                  type: "vocabulary",
                  path: "content/words.json",
                },
              ],
            }),
          ),
        ),
      },
      {
        path: "content/words.json",
        bytes: encoder.encode(JSON.stringify(collection())),
      },
    ]);

    expect(await errorOf(() => parsePackZip(archive))).toContain("declares");
  });

  it("rejects a media reference missing from the pack", async () => {
    const withMedia = collection(true);
    const archive = createZip([
      {
        path: "pack.json",
        bytes: encoder.encode(JSON.stringify(manifest())),
      },
      {
        path: "content/words.json",
        bytes: encoder.encode(JSON.stringify(withMedia)),
      },
    ]);

    expect(await errorOf(() => parsePackZip(archive))).toContain(
      "missing media",
    );
  });

  it("rejects duplicate item IDs across collections", async () => {
    const first = collection();
    const second: ContentCollection = {
      ...first,
      id: "pack-vocabulary-two",
      items: first.items.map((item) => ({
        ...item,
        collectionId: "pack-vocabulary-two",
      })),
    };
    const archive = createZip([
      {
        path: "pack.json",
        bytes: encoder.encode(
          JSON.stringify(
            manifest({
              content: [
                { id: first.id, path: "content/first.json" },
                { id: second.id, path: "content/second.json" },
              ],
            }),
          ),
        ),
      },
      {
        path: "content/first.json",
        bytes: encoder.encode(JSON.stringify(first)),
      },
      {
        path: "content/second.json",
        bytes: encoder.encode(JSON.stringify(second)),
      },
    ]);

    expect(await errorOf(() => parsePackZip(archive))).toContain(
      "duplicate item ID",
    );
  });
});

describe("pack ZIP export", () => {
  it("round-trips collections, assets, and licensing", async () => {
    const parsed: PreparedPackImport = await parsePackZip(packFixture());
    const exported = await buildPackZip({
      pack: parsed.pack,
      collections: parsed.collections,
      assets: parsed.assets,
    });
    const reparsed = await parsePackZip(exported);

    expect(reparsed.pack).toEqual(parsed.pack);
    expect(reparsed.pack.licenseText).toBe("Custom license text.");
    expect(reparsed.collections).toEqual(parsed.collections);
    expect(reparsed.assets).toHaveLength(1);
    expect(await reparsed.assets[0]?.blob.text()).toBe("asset text");
  });

  it("validates the optional license file", async () => {
    const archive = createZip([
      {
        path: "pack.json",
        bytes: encoder.encode(JSON.stringify(manifest())),
      },
      {
        path: "content/words.json",
        bytes: encoder.encode(JSON.stringify(collection())),
      },
      { path: "LICENSE.txt", bytes: new Uint8Array([0xff, 0xfe]) },
    ]);

    expect(await errorOf(() => parsePackZip(archive))).toContain("valid UTF-8");
  });
});

function packFixture(): Uint8Array {
  return createZip([
    {
      path: "pack.json",
      bytes: encoder.encode(
        JSON.stringify(
          manifest({
            assets: [{ path: "media/guide.txt", type: "other" }],
          }),
        ),
      ),
    },
    {
      path: "content/words.json",
      bytes: encoder.encode(JSON.stringify(collection())),
    },
    { path: "LICENSE.txt", bytes: encoder.encode("Custom license text.") },
    { path: "media/guide.txt", bytes: encoder.encode("asset text") },
  ]);
}
