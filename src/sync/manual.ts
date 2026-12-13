import type { StorageAdapter } from "../storage/types";
import { createEncryptedSyncCodec } from "./codec";
import { createSyncEngine, type SyncRunResult } from "./engine";
import type { SyncProvider } from "./provider";
import { createWebDavSyncProvider } from "./webdav-provider";

/** Runtime credentials. Nothing here is persisted by this module. */
export interface ManualWebDavSyncSettings {
  /** Full HTTPS URL of the synchronization document. */
  readonly url: string;
  readonly username?: string;
  readonly password?: string;
  readonly passphrase: string;
}

export interface ManualWebDavSyncOptions {
  readonly fetch?: typeof fetch;
  readonly now?: () => Date;
  /** Test seam. Production uses the PBKDF2 default. */
  readonly iterations?: number;
}

/**
 * One manual encrypted synchronization over any provider. Credentials stay in
 * the caller's memory; only the encrypted document reaches the provider.
 */
export async function synchronizeWithProvider(
  storage: StorageAdapter,
  provider: SyncProvider,
  credentials: Pick<ManualWebDavSyncSettings, "passphrase">,
  options: ManualWebDavSyncOptions = {},
): Promise<SyncRunResult> {
  if (credentials.passphrase.length === 0) {
    throw new Error("A synchronization passphrase is required.");
  }

  const codec = createEncryptedSyncCodec(
    credentials.passphrase,
    options.iterations === undefined ? {} : { iterations: options.iterations },
  );

  return createSyncEngine({
    storage,
    provider,
    codec,
    ...(options.now === undefined ? {} : { now: options.now }),
  }).synchronize();
}

/**
 * One manual encrypted synchronization over WebDAV. Credentials stay in the
 * caller's memory; only the encrypted document reaches the provider.
 */
export async function synchronizeWithWebDav(
  storage: StorageAdapter,
  settings: ManualWebDavSyncSettings,
  options: ManualWebDavSyncOptions = {},
): Promise<SyncRunResult> {
  if (settings.passphrase.length === 0) {
    throw new Error("A synchronization passphrase is required.");
  }

  const provider = createWebDavSyncProvider({
    url: settings.url,
    ...(settings.username === undefined ? {} : { username: settings.username }),
    ...(settings.password === undefined ? {} : { password: settings.password }),
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
  });

  return synchronizeWithProvider(storage, provider, settings, options);
}
