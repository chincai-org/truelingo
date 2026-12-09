import { deflateRawSync, crc32 as nodeCrc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  createZip,
  readZip,
  type ZipEntry,
  ZipError,
} from "../../src/content/import/zip";

const encoder = new TextEncoder();

interface RawEntry {
  readonly path: string;
  readonly text: string;
  readonly deflate?: boolean;
  readonly encrypted?: boolean;
  readonly badCrc?: boolean;
  readonly declaredUncompressed?: number;
}

function rawZip(entries: readonly RawEntry[]): Uint8Array {
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.path);
    const raw = encoder.encode(entry.text);
    const body = entry.deflate === true ? deflateRawSync(raw) : raw;
    const method = entry.deflate === true ? 8 : 0;
    const flags = 0x0800 | (entry.encrypted === true ? 1 : 0);
    const crc = nodeCrc32(raw) + (entry.badCrc === true ? 1 : 0);
    const declaredSize = entry.declaredUncompressed ?? raw.byteLength;

    const local = new Uint8Array(30 + name.byteLength + body.byteLength);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, flags, true);
    localView.setUint16(8, method, true);
    localView.setUint32(14, crc, true);
    localView.setUint32(18, body.byteLength, true);
    localView.setUint32(22, declaredSize, true);
    localView.setUint16(26, name.byteLength, true);
    local.set(name, 30);
    local.set(body, 30 + name.byteLength);
    locals.push(local);

    const central = new Uint8Array(46 + name.byteLength);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, flags, true);
    centralView.setUint16(10, method, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, body.byteLength, true);
    centralView.setUint32(24, declaredSize, true);
    centralView.setUint16(28, name.byteLength, true);
    centralView.setUint32(42, offset, true);
    central.set(name, 46);
    centrals.push(central);

    offset += local.byteLength;
  }

  const centralSize = centrals.reduce(
    (total, chunk) => total + chunk.byteLength,
    0,
  );
  const eocd = new Uint8Array(22);
  const view = new DataView(eocd.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, entries.length, true);
  view.setUint16(10, entries.length, true);
  view.setUint32(12, centralSize, true);
  view.setUint32(16, offset, true);

  const chunks = [...locals, ...centrals, eocd];
  const result = new Uint8Array(
    chunks.reduce((total, chunk) => total + chunk.byteLength, 0),
  );
  let cursor = 0;
  for (const chunk of chunks) {
    result.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  return result;
}

function withEocdComment(archive: Uint8Array, comment: string): Uint8Array {
  const commentBytes = encoder.encode(comment);
  const result = new Uint8Array(archive.byteLength + commentBytes.byteLength);
  result.set(archive);
  const view = new DataView(result.buffer);
  view.setUint16(archive.byteLength - 2, commentBytes.byteLength, true);
  result.set(commentBytes, archive.byteLength);
  return result;
}

async function errorOf(action: () => Promise<unknown>): Promise<string> {
  try {
    await action();
  } catch (error) {
    if (error instanceof ZipError) {
      return error.message;
    }
    throw error;
  }
  throw new Error("Expected the ZIP operation to fail.");
}

describe("ZIP reader", () => {
  it("reads stored and deflated entries", async () => {
    const archive = rawZip([
      { path: "pack.json", text: '{"ok":true}' },
      { path: "content/words.json", text: '{"words":[]}', deflate: true },
    ]);

    const entries = await readZip(archive);

    expect(new TextDecoder().decode(entries.get("pack.json"))).toBe(
      '{"ok":true}',
    );
    expect(new TextDecoder().decode(entries.get("content/words.json"))).toBe(
      '{"words":[]}',
    );
  });

  it("ignores explicit directory entries", async () => {
    const archive = rawZip([
      { path: "content/", text: "" },
      { path: "content/words.json", text: '{"ok":true}' },
    ]);

    const entries = await readZip(archive);

    expect(entries.has("content/")).toBe(false);
    expect(new TextDecoder().decode(entries.get("content/words.json"))).toBe(
      '{"ok":true}',
    );
  });

  it("finds the end record when a comment contains its signature", async () => {
    const archive = withEocdComment(
      rawZip([{ path: "pack.json", text: "{}" }]),
      "comment with PK\u0005\u0006 inside",
    );

    const entries = await readZip(archive);

    expect(new TextDecoder().decode(entries.get("pack.json"))).toBe("{}");
  });

  it("rejects traversal paths", async () => {
    const archive = rawZip([{ path: "../escape.txt", text: "escape" }]);

    expect(await errorOf(() => readZip(archive))).toContain("unsafe");
  });

  it("rejects duplicate entries", async () => {
    const archive = rawZip([
      { path: "pack.json", text: "one" },
      { path: "pack.json", text: "two" },
    ]);

    expect(await errorOf(() => readZip(archive))).toContain("duplicate");
  });

  it("rejects encrypted entries", async () => {
    const archive = rawZip([
      { path: "pack.json", text: "secret", encrypted: true },
    ]);

    expect(await errorOf(() => readZip(archive))).toContain("Encrypted");
  });

  it("rejects a CRC mismatch", async () => {
    const archive = rawZip([{ path: "pack.json", text: "{}", badCrc: true }]);

    expect(await errorOf(() => readZip(archive))).toContain("CRC");
  });

  it("rejects a truncated archive", async () => {
    const archive = rawZip([{ path: "pack.json", text: "{}" }]);

    expect(await errorOf(() => readZip(archive.slice(0, 20)))).toContain(
      "end-of-central-directory",
    );
  });

  it("enforces the archive size limit", async () => {
    const archive = rawZip([{ path: "pack.json", text: "{}" }]);

    expect(await errorOf(() => readZip(archive, { maxBytes: 10 }))).toContain(
      "limit",
    );
  });

  it("stops a deflated entry that exceeds the entry limit", async () => {
    const archive = rawZip([
      {
        path: "pack.json",
        text: "a".repeat(4_096),
        deflate: true,
        declaredUncompressed: 8,
      },
    ]);

    expect(
      await errorOf(() => readZip(archive, { maxEntryBytes: 1_024 })),
    ).toContain("limit");
  });
});

describe("ZIP writer", () => {
  it("round-trips stored entries", async () => {
    const entries: readonly ZipEntry[] = [
      { path: "pack.json", bytes: encoder.encode('{"format":"test"}') },
      { path: "media/a.txt", bytes: encoder.encode("asset") },
    ];

    const parsed = await readZip(createZip(entries));

    expect(new TextDecoder().decode(parsed.get("pack.json"))).toBe(
      '{"format":"test"}',
    );
    expect(new TextDecoder().decode(parsed.get("media/a.txt"))).toBe("asset");
  });

  it("rejects unsafe and duplicate entry paths", () => {
    expect(() =>
      createZip([{ path: "../escape.txt", bytes: encoder.encode("x") }]),
    ).toThrow(/unsafe/);

    expect(() =>
      createZip([
        { path: "same.txt", bytes: encoder.encode("a") },
        { path: "same.txt", bytes: encoder.encode("b") },
      ]),
    ).toThrow(/duplicate/);
  });
});
