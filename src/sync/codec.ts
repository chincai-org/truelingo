import {
  decryptSyncPayload,
  type EncryptedSyncPayload,
  encryptSyncPayload,
  SyncCryptoError,
} from "./crypto";
import { parseSyncDocument, type SyncDocument } from "./document";

/** Converts a synchronization document to and from the provider payload. */
export interface SyncCodec {
  encode(document: SyncDocument): Promise<string>;
  decode(payload: string): Promise<SyncDocument>;
}

export interface EncryptedSyncCodecOptions {
  /** Test seam. Production uses the PBKDF2 default. */
  readonly iterations?: number;
}

/**
 * The only supported production codec: the document is serialized, encrypted,
 * and stored as a versioned envelope. Providers see ciphertext only.
 */
export function createEncryptedSyncCodec(
  passphrase: string,
  options: EncryptedSyncCodecOptions = {},
): SyncCodec {
  const encryptionOptions =
    options.iterations === undefined ? {} : { iterations: options.iterations };

  return {
    async encode(document) {
      return JSON.stringify(
        await encryptSyncPayload(
          JSON.stringify(document),
          passphrase,
          encryptionOptions,
        ),
      );
    },

    async decode(payload) {
      let envelope: unknown;
      try {
        envelope = JSON.parse(payload);
      } catch {
        throw new SyncCryptoError(
          "The synchronization payload is not valid JSON.",
        );
      }
      const plaintext = await decryptSyncPayload(
        envelope as EncryptedSyncPayload,
        passphrase,
      );
      return parseSyncDocument(JSON.parse(plaintext));
    },
  };
}
