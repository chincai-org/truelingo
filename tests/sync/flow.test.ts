import { describe, expect, it } from "vitest";
import type { ReviewHistoryRecord } from "../../src/storage/types";
import { decryptSyncPayload, encryptSyncPayload } from "../../src/sync/crypto";
import { createSyncDocument, parseSyncDocument } from "../../src/sync/document";
import { createMemorySyncProvider } from "../../src/sync/memory-provider";

const PASSPHRASE = "correct horse battery staple";
const NOW = "2026-01-01T00:00:00.000Z";

function reviewEvent(): ReviewHistoryRecord {
  return {
    id: "event-1",
    studySetId: "set-1",
    itemId: "unique-item-marker",
    reviewedAt: NOW,
    result: "correct",
    deviceId: "device-a",
    schedulingAlgorithm: "truelingo-srs",
    schedulingVersion: 1,
  };
}

function document() {
  return createSyncDocument(
    {
      studySets: [],
      progress: [],
      reviewHistory: [reviewEvent()],
      settings: [],
      bookmarks: [],
      notes: [],
      courseProgress: [],
    },
    { deviceId: "device-a", now: () => new Date(NOW) },
  );
}

describe("encrypted synchronization flow", () => {
  it("round-trips a document through a provider without exposing plaintext", async () => {
    const original = document();
    const encrypted = await encryptSyncPayload(
      JSON.stringify(original),
      PASSPHRASE,
      { iterations: 1_000 },
    );
    const provider = createMemorySyncProvider();
    const written = await provider.write(JSON.stringify(encrypted));

    expect(JSON.stringify(written)).not.toContain("unique-item-marker");
    expect(JSON.stringify(written)).not.toContain(PASSPHRASE);

    const remote = await provider.read();
    expect(remote).toBeDefined();
    const decrypted = await decryptSyncPayload(
      JSON.parse(remote?.payload ?? "null") as typeof encrypted,
      PASSPHRASE,
    );

    expect(parseSyncDocument(JSON.parse(decrypted))).toEqual(original);
  });

  it("does not expose a document when the passphrase is wrong", async () => {
    const encrypted = await encryptSyncPayload(
      JSON.stringify(document()),
      PASSPHRASE,
      { iterations: 1_000 },
    );

    await expect(decryptSyncPayload(encrypted, "wrong")).rejects.toThrow(
      /passphrase is wrong/i,
    );
  });
});
