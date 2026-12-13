/** One immutable remote version plus its opaque payload. */
export interface RemoteSyncSnapshot {
  readonly revision: string;
  /**
   * Encrypted serialized synchronization document. Provider adapters never
   * receive plaintext learning data, passphrases, or keys.
   */
  readonly payload: string;
}

export interface SyncWriteOptions {
  /**
   * Revision the upload is based on. Providers reject the write when the
   * remote revision moved, which prevents an unnoticed overwrite.
   */
  readonly expectedRevision?: string;
}

/**
 * Optional append-only object storage. Providers that expose it let the engine
 * upload only new encrypted segments instead of replacing one full document.
 * Keys are chosen by the engine and are never reused.
 */
export interface SyncObjectStore {
  list(): Promise<readonly string[]>;
  read(key: string): Promise<RemoteSyncSnapshot | undefined>;
  write(
    key: string,
    payload: string,
    options?: SyncWriteOptions,
  ): Promise<RemoteSyncSnapshot>;
  remove(key: string): Promise<void>;
}

/** Provider-independent remote storage. Provider adapters implement this. */
export interface SyncProvider {
  read(): Promise<RemoteSyncSnapshot | undefined>;
  write(
    payload: string,
    options?: SyncWriteOptions,
  ): Promise<RemoteSyncSnapshot>;
  /** When present, the engine uses segment uploads instead of one document. */
  readonly objects?: SyncObjectStore;
}

export class SyncProviderError extends Error {
  public readonly status?: number;

  public constructor(message: string, status?: number) {
    super(message);
    this.name = "SyncProviderError";
    this.status = status;
  }
}

export class SyncProviderConfigurationError extends SyncProviderError {
  public constructor(message: string) {
    super(message);
    this.name = "SyncProviderConfigurationError";
  }
}

export class SyncProviderAuthError extends SyncProviderError {
  public constructor(message: string, status?: number) {
    super(message, status);
    this.name = "SyncProviderAuthError";
  }
}

export class SyncProviderConflictError extends SyncProviderError {
  public constructor(message: string, status?: number) {
    super(message, status);
    this.name = "SyncProviderConflictError";
  }
}

export class SyncProviderNetworkError extends SyncProviderError {
  public constructor(message: string) {
    super(message);
    this.name = "SyncProviderNetworkError";
  }
}
