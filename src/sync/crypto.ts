import { decodeBase64, encodeBase64 } from "./base64";

type Bytes = Uint8Array<ArrayBuffer>;

const SALT_BYTES = 16;
const IV_BYTES = 12;
const AUTHENTICATED_DATA = new TextEncoder().encode(
  "truelingo-sync-payload-v1",
);

/** OWASP 2023 guidance for PBKDF2-HMAC-SHA-256. */
export const DEFAULT_PBKDF2_ITERATIONS = 600_000;
/**
 * An untrusted payload chooses its own iteration count. Without an upper bound
 * a malicious or corrupted document could freeze the tab deriving a key.
 */
export const MAX_PBKDF2_ITERATIONS = 10_000_000;

export class SyncCryptoError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "SyncCryptoError";
  }
}

/**
 * Envelope written to a provider. It contains authenticated ciphertext and the
 * public derivation parameters, never the passphrase or plaintext.
 */
export interface EncryptedSyncPayload {
  readonly version: 1;
  readonly algorithm: "AES-GCM";
  readonly kdf: "PBKDF2-SHA-256";
  readonly iterations: number;
  readonly salt: string;
  readonly iv: string;
  readonly ciphertext: string;
}

export interface EncryptSyncPayloadOptions {
  readonly iterations?: number;
  /** Test seam. Production calls always use fresh random values. */
  readonly salt?: Bytes;
  /** Test seam. Production calls always use fresh random values. */
  readonly iv?: Bytes;
}

function webCrypto(): Crypto {
  const value = globalThis.crypto;
  if (value === undefined) {
    throw new SyncCryptoError(
      "Web Crypto is unavailable, so synchronization encryption cannot run.",
    );
  }
  return value;
}

function subtle(): SubtleCrypto {
  const value = webCrypto().subtle;
  if (value === undefined) {
    throw new SyncCryptoError(
      "Web Crypto is unavailable, so synchronization encryption cannot run.",
    );
  }
  return value;
}

function randomBytes(length: number): Bytes {
  const bytes = new Uint8Array(length);
  webCrypto().getRandomValues(bytes);
  return bytes;
}

function toBase64(bytes: Bytes): string {
  return encodeBase64(bytes);
}

function fromBase64(value: string): Bytes {
  return decodeBase64(value);
}

/**
 * Derived keys are expensive (PBKDF2) and object vaults repeat the same
 * payloads across syncs. Keys are cached by a digest so the passphrase itself
 * is never retained in the cache. Bounded to cover a full snapshot plus the
 * compaction threshold of segments.
 */
const KEY_CACHE_LIMIT = 12;
const keyCache = new Map<string, CryptoKey>();

async function cacheIdentifier(
  passphrase: string,
  salt: Bytes,
  iterations: number,
): Promise<string> {
  const material = new TextEncoder().encode(
    `${iterations}\u0000${toBase64(salt)}\u0000${passphrase}`,
  );
  const digest = await subtle().digest("SHA-256", material);
  return toBase64(new Uint8Array(digest));
}

async function deriveKey(
  passphrase: string,
  salt: Bytes,
  iterations: number,
): Promise<CryptoKey> {
  const identifier = await cacheIdentifier(passphrase, salt, iterations);
  const cached = keyCache.get(identifier);
  if (cached !== undefined) {
    return cached;
  }
  const material = await subtle().importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const key = await subtle().deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  if (keyCache.size >= KEY_CACHE_LIMIT) {
    const oldest = keyCache.keys().next().value;
    if (oldest !== undefined) {
      keyCache.delete(oldest);
    }
  }
  keyCache.set(identifier, key);
  return key;
}

/** Drops cached keys, for example after the user disconnects a provider. */
export function clearSyncKeyCache(): void {
  keyCache.clear();
}

function requirePassphrase(passphrase: string): void {
  if (passphrase.length === 0) {
    throw new SyncCryptoError("An encryption passphrase is required.");
  }
}

export async function encryptSyncPayload(
  plaintext: string,
  passphrase: string,
  options: EncryptSyncPayloadOptions = {},
): Promise<EncryptedSyncPayload> {
  requirePassphrase(passphrase);
  const iterations = options.iterations ?? DEFAULT_PBKDF2_ITERATIONS;
  const salt = options.salt ?? randomBytes(SALT_BYTES);
  const iv = options.iv ?? randomBytes(IV_BYTES);
  if (
    !Number.isInteger(iterations) ||
    iterations < 1_000 ||
    iterations > MAX_PBKDF2_ITERATIONS ||
    salt.length < SALT_BYTES ||
    iv.length !== IV_BYTES
  ) {
    throw new SyncCryptoError("Invalid encryption parameters.");
  }

  const key = await deriveKey(passphrase, salt, iterations);
  const ciphertext = await subtle().encrypt(
    { name: "AES-GCM", iv, additionalData: AUTHENTICATED_DATA },
    key,
    new TextEncoder().encode(plaintext),
  );

  return {
    version: 1,
    algorithm: "AES-GCM",
    kdf: "PBKDF2-SHA-256",
    iterations,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
  };
}

function validatePayload(value: EncryptedSyncPayload): void {
  if (typeof value !== "object" || value === null) {
    throw new SyncCryptoError("Invalid synchronization payload.");
  }
  if (value.version !== 1) {
    throw new SyncCryptoError(
      `Unsupported synchronization payload version: ${String(value.version)}.`,
    );
  }
  if (value.algorithm !== "AES-GCM" || value.kdf !== "PBKDF2-SHA-256") {
    throw new SyncCryptoError("Unsupported synchronization encryption.");
  }
  if (
    !Number.isInteger(value.iterations) ||
    value.iterations < 1_000 ||
    value.iterations > MAX_PBKDF2_ITERATIONS ||
    typeof value.salt !== "string" ||
    typeof value.iv !== "string" ||
    typeof value.ciphertext !== "string"
  ) {
    throw new SyncCryptoError("Invalid synchronization payload.");
  }
}

export async function decryptSyncPayload(
  payload: EncryptedSyncPayload,
  passphrase: string,
): Promise<string> {
  requirePassphrase(passphrase);
  validatePayload(payload);

  let salt: Bytes;
  let iv: Bytes;
  let ciphertext: Bytes;
  try {
    salt = fromBase64(payload.salt);
    iv = fromBase64(payload.iv);
    ciphertext = fromBase64(payload.ciphertext);
  } catch {
    throw new SyncCryptoError("Invalid synchronization payload encoding.");
  }
  if (salt.length < SALT_BYTES || iv.length !== IV_BYTES) {
    throw new SyncCryptoError("Invalid synchronization payload parameters.");
  }

  const key = await deriveKey(passphrase, salt, payload.iterations);
  try {
    const plaintext = await subtle().decrypt(
      { name: "AES-GCM", iv, additionalData: AUTHENTICATED_DATA },
      key,
      ciphertext,
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new SyncCryptoError(
      "Unable to decrypt the synchronization payload. The passphrase is wrong or the payload was tampered with.",
    );
  }
}
