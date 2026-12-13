import { describe, expect, it } from "vitest";
import {
  clearSyncKeyCache,
  DEFAULT_PBKDF2_ITERATIONS,
  decryptSyncPayload,
  type EncryptedSyncPayload,
  encryptSyncPayload,
  MAX_PBKDF2_ITERATIONS,
  SyncCryptoError,
} from "../../src/sync/crypto";

const PASSPHRASE = "correct horse battery staple";
const FAST = { iterations: 1_000 };

describe("synchronization payload encryption", () => {
  it("round-trips a payload through authenticated encryption", async () => {
    const plaintext = JSON.stringify({ greeting: "こんにちは", count: 3 });

    const payload = await encryptSyncPayload(plaintext, PASSPHRASE, FAST);
    const decrypted = await decryptSyncPayload(payload, PASSPHRASE);

    expect(decrypted).toBe(plaintext);
  });

  it("keeps decrypting the same payload and after the key cache is cleared", async () => {
    const payload = await encryptSyncPayload("secret", PASSPHRASE, FAST);

    expect(await decryptSyncPayload(payload, PASSPHRASE)).toBe("secret");
    expect(await decryptSyncPayload(payload, PASSPHRASE)).toBe("secret");
    clearSyncKeyCache();
    expect(await decryptSyncPayload(payload, PASSPHRASE)).toBe("secret");
  });

  it("uses authenticated AES-GCM with a passphrase-derived key", async () => {
    const payload = await encryptSyncPayload("secret", PASSPHRASE, FAST);

    expect(payload).toMatchObject({
      version: 1,
      algorithm: "AES-GCM",
      kdf: "PBKDF2-SHA-256",
      iterations: 1_000,
    });
    expect(DEFAULT_PBKDF2_ITERATIONS).toBeGreaterThanOrEqual(600_000);
  });

  it("never stores the plaintext or passphrase in the envelope", async () => {
    const plaintext = "very-distinctive-plaintext";
    const payload = await encryptSyncPayload(plaintext, PASSPHRASE, FAST);
    const serialized = JSON.stringify(payload);

    expect(serialized).not.toContain(plaintext);
    expect(serialized).not.toContain(PASSPHRASE);
  });

  it("produces a different ciphertext for each encryption", async () => {
    const first = await encryptSyncPayload("same", PASSPHRASE, FAST);
    const second = await encryptSyncPayload("same", PASSPHRASE, FAST);

    expect(first.salt).not.toBe(second.salt);
    expect(first.iv).not.toBe(second.iv);
    expect(first.ciphertext).not.toBe(second.ciphertext);
  });

  it("rejects a wrong passphrase without leaking details", async () => {
    const payload = await encryptSyncPayload("secret", PASSPHRASE, FAST);

    await expect(decryptSyncPayload(payload, "wrong")).rejects.toThrow(
      SyncCryptoError,
    );
  });

  it("rejects a tampered ciphertext", async () => {
    const payload = await encryptSyncPayload("secret", PASSPHRASE, FAST);
    const tampered = {
      ...payload,
      ciphertext: `${payload.ciphertext.slice(0, -4)}AAAA`,
    };

    await expect(decryptSyncPayload(tampered, PASSPHRASE)).rejects.toThrow(
      SyncCryptoError,
    );
  });

  it("rejects a tampered salt or IV", async () => {
    const payload = await encryptSyncPayload("secret", PASSPHRASE, FAST);
    const other = await encryptSyncPayload("secret", PASSPHRASE, FAST);

    await expect(
      decryptSyncPayload({ ...payload, salt: other.salt }, PASSPHRASE),
    ).rejects.toThrow(SyncCryptoError);
    await expect(
      decryptSyncPayload({ ...payload, iv: other.iv }, PASSPHRASE),
    ).rejects.toThrow(SyncCryptoError);
  });

  it("rejects an untrusted key-derivation cost", async () => {
    const payload = await encryptSyncPayload("secret", PASSPHRASE, FAST);

    // The provider chooses this field. Deriving a key could otherwise freeze
    // the tab for an unbounded amount of time.
    await expect(
      decryptSyncPayload(
        { ...payload, iterations: MAX_PBKDF2_ITERATIONS + 1 },
        PASSPHRASE,
      ),
    ).rejects.toThrow(SyncCryptoError);
    await expect(
      decryptSyncPayload({ ...payload, iterations: 2_000_000_000 }, PASSPHRASE),
    ).rejects.toThrow(/payload/i);
  });

  it("rejects an envelope that is not an object", async () => {
    await expect(
      decryptSyncPayload(null as unknown as EncryptedSyncPayload, PASSPHRASE),
    ).rejects.toThrow(SyncCryptoError);
  });

  it("rejects an unsupported envelope version", async () => {
    const payload = await encryptSyncPayload("secret", PASSPHRASE, FAST);

    await expect(
      decryptSyncPayload({ ...payload, version: 2 as 1 }, PASSPHRASE),
    ).rejects.toThrow(/version/i);
  });
});
