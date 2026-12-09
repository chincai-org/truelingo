import { describe, expect, it } from "vitest";
import {
  compressBlobForStorage,
  decompressStoredBlob,
} from "../../src/storage/compression";

function textBlob(text: string, type = "text/plain"): Blob {
  return new Blob([text], { type });
}

describe("stored media compression", () => {
  it("compresses repetitive text and restores the original bytes", async () => {
    const original = textBlob("station ".repeat(500));
    const prepared = await compressBlobForStorage(original);

    expect(prepared.compression).toBe("gzip");
    expect(prepared.blob.size).toBeLessThan(original.size);

    const restored = await decompressStoredBlob(
      prepared.blob,
      prepared.compression,
      original.type,
    );
    expect(restored.type).toBe("text/plain");
    expect(await restored.text()).toBe(await original.text());
  });

  it("keeps small media uncompressed", async () => {
    const original = textBlob("short");

    const prepared = await compressBlobForStorage(original);

    expect(prepared.compression).toBeUndefined();
    expect(prepared.blob).toBe(original);
  });

  it("leaves already-compressed audio and images alone", async () => {
    const audio = new Blob([new Uint8Array(4096)], { type: "audio/mpeg" });
    const image = new Blob([new Uint8Array(4096)], { type: "image/png" });

    expect((await compressBlobForStorage(audio)).compression).toBeUndefined();
    expect((await compressBlobForStorage(image)).compression).toBeUndefined();
  });

  it("passes through blobs that are not worth compressing", async () => {
    const bytes = new Uint8Array(4096);
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
    const original = new Blob([bytes], { type: "application/octet-stream" });

    const prepared = await compressBlobForStorage(original);

    expect(prepared.compression).toBeUndefined();
    expect(prepared.blob).toBe(original);
  });
});
