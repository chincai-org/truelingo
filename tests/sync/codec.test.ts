import { describe, expect, it } from "vitest";
import { createEncryptedSyncCodec } from "../../src/sync/codec";
import { createSyncDocument } from "../../src/sync/document";

const DOCUMENT = createSyncDocument(
  {
    studySets: [],
    progress: [],
    reviewHistory: [],
    settings: [],
    bookmarks: [],
    notes: [],
    courseProgress: [],
  },
  { deviceId: "device-a", now: () => new Date("2026-01-01T00:00:00.000Z") },
);

describe("encrypted synchronization codec", () => {
  it("round-trips a document through the encrypted envelope", async () => {
    const codec = createEncryptedSyncCodec("passphrase", { iterations: 1_000 });

    const payload = await codec.encode(DOCUMENT);
    const decoded = await codec.decode(payload);

    expect(decoded).toEqual(DOCUMENT);
    expect(payload).not.toContain("device-a");
    expect(JSON.parse(payload)).toMatchObject({
      version: 1,
      algorithm: "AES-GCM",
    });
  });

  it("rejects a wrong passphrase", async () => {
    const encoded = await createEncryptedSyncCodec("right", {
      iterations: 1_000,
    }).encode(DOCUMENT);
    const wrong = createEncryptedSyncCodec("wrong", { iterations: 1_000 });

    await expect(wrong.decode(encoded)).rejects.toThrow(/passphrase/i);
  });

  it("reports a payload that is not JSON instead of crashing", async () => {
    const codec = createEncryptedSyncCodec("passphrase", { iterations: 1_000 });

    await expect(codec.decode("<html>not a payload</html>")).rejects.toThrow(
      /not valid JSON/i,
    );
  });
});
