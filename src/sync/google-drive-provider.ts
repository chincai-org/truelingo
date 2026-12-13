import { isSyncObjectKey } from "./object-key";
import {
  type RemoteSyncSnapshot,
  type SyncProvider,
  SyncProviderAuthError,
  SyncProviderConfigurationError,
  SyncProviderConflictError,
  SyncProviderError,
  SyncProviderNetworkError,
  type SyncWriteOptions,
} from "./provider";

const DRIVE_FILES = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const DEFAULT_FILE_NAME = "truelingo-sync.enc";
const DEFAULT_TIMEOUT_MS = 30_000;

export interface GoogleDriveSyncProviderOptions {
  /** Short-lived OAuth access token. The token manager handles refresh. */
  readonly accessToken: () => Promise<string>;
  readonly fileName?: string;
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
}

interface DriveFile {
  readonly id: string;
  readonly name?: string;
  readonly etag?: string;
  readonly version?: string;
}

function configurationError(message: string): never {
  throw new SyncProviderConfigurationError(message);
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function fileFrom(value: unknown): DriveFile | undefined {
  const record = recordOf(value);
  if (record === undefined) {
    return undefined;
  }
  const id = record.id;
  if (typeof id !== "string" || id.length === 0) {
    return undefined;
  }
  return {
    id,
    ...(typeof record.name === "string" ? { name: record.name } : {}),
    ...(typeof record.etag === "string" ? { etag: record.etag } : {}),
    ...(typeof record.version === "number" || typeof record.version === "string"
      ? { version: String(record.version) }
      : {}),
  };
}

function revisionOf(file: DriveFile | undefined): string | undefined {
  return file?.etag;
}

function requireRevision(file: DriveFile | undefined): string {
  const revision = revisionOf(file);
  if (revision === undefined) {
    return configurationError(
      "Google Drive did not return an ETag, so revisions cannot be tracked.",
    );
  }
  return revision;
}

function escapeQuery(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

/**
 * Stores one encrypted synchronization document in the Drive app-data folder,
 * plus append-only encrypted object files for delta uploads. The adapter sees
 * opaque ciphertext only; OAuth tokens are supplied at runtime and never stored
 * or included in errors.
 */
export function createGoogleDriveSyncProvider(
  options: GoogleDriveSyncProviderOptions,
): SyncProvider {
  const fileName = options.fileName ?? DEFAULT_FILE_NAME;
  if (fileName.trim().length === 0) {
    return configurationError("A Google Drive file name is required.");
  }
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
    return configurationError(
      "The Google Drive timeout must be a positive integer.",
    );
  }
  const doFetch: typeof fetch =
    options.fetch ?? ((input, init) => globalThis.fetch(input, init));

  async function send(url: string, init: RequestInit): Promise<Response> {
    const accessToken = await options.accessToken();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await doFetch(url, {
        ...init,
        headers: {
          ...(init.headers as Record<string, string> | undefined),
          authorization: `Bearer ${accessToken}`,
        },
        signal: controller.signal,
        cache: "no-store",
      });
    } catch {
      throw new SyncProviderNetworkError(
        "Google Drive request failed. Check the network connection and authorization.",
      );
    } finally {
      clearTimeout(timer);
    }
  }

  function requireSuccess(response: Response): void {
    if (response.ok) {
      return;
    }
    if (response.status === 401 || response.status === 403) {
      throw new SyncProviderAuthError(
        "Google Drive authorization failed.",
        response.status,
      );
    }
    if (response.status === 409 || response.status === 412) {
      throw new SyncProviderConflictError(
        "The Google Drive synchronization document changed before this request.",
        response.status,
      );
    }
    throw new SyncProviderError(
      `Google Drive request failed with status ${response.status}.`,
      response.status,
    );
  }

  async function findFile(): Promise<DriveFile | undefined> {
    const url = new URL(DRIVE_FILES);
    url.searchParams.set("spaces", "appDataFolder");
    url.searchParams.set(
      "q",
      `name='${escapeQuery(fileName)}' and trashed=false`,
    );
    url.searchParams.set("fields", "files(id,etag,version)");
    url.searchParams.set("pageSize", "1");
    const response = await send(url.toString(), { method: "GET" });
    requireSuccess(response);
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new SyncProviderError(
        "Google Drive returned an invalid file list.",
      );
    }
    const files = recordOf(body)?.files;
    if (!Array.isArray(files) || files.length === 0) {
      return undefined;
    }
    const file = fileFrom(files[0]);
    if (file === undefined) {
      throw new SyncProviderError(
        "Google Drive returned an invalid file record.",
      );
    }
    return file;
  }

  async function createFile(name: string = fileName): Promise<DriveFile> {
    const url = new URL(DRIVE_FILES);
    url.searchParams.set("fields", "id,etag,version");
    const response = await send(url.toString(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name,
        parents: ["appDataFolder"],
      }),
    });
    requireSuccess(response);
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new SyncProviderError(
        "Google Drive returned an invalid created-file response.",
      );
    }
    const file = fileFrom(body);
    if (file === undefined) {
      throw new SyncProviderError(
        "Google Drive did not return the created file.",
      );
    }
    return file;
  }

  async function uploadContent(
    fileId: string,
    payload: string,
    expectedRevision: string | undefined,
  ): Promise<RemoteSyncSnapshot> {
    const url = new URL(`${DRIVE_UPLOAD}/${encodeURIComponent(fileId)}`);
    url.searchParams.set("uploadType", "media");
    url.searchParams.set("fields", "id,etag,version");
    const response = await send(url.toString(), {
      method: "PATCH",
      headers: {
        "content-type": "application/octet-stream",
        ...(expectedRevision === undefined
          ? {}
          : { "if-match": expectedRevision }),
      },
      body: payload,
    });
    requireSuccess(response);
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new SyncProviderError(
        "Google Drive returned an invalid upload response.",
      );
    }
    return {
      revision: requireRevision(fileFrom(body)),
      payload,
    };
  }

  const objectFiles = new Map<string, DriveFile>();

  /**
   * Object files live in the same hidden app-data folder and are identified by
   * their name. The legacy document name does not match the object-key shape,
   * so both protocols can coexist during migration.
   */
  async function listObjectFiles(): Promise<DriveFile[]> {
    const url = new URL(DRIVE_FILES);
    url.searchParams.set("spaces", "appDataFolder");
    url.searchParams.set("q", "trashed=false");
    url.searchParams.set("fields", "files(id,name,etag,version)");
    url.searchParams.set("pageSize", "1000");
    const response = await send(url.toString(), { method: "GET" });
    requireSuccess(response);
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new SyncProviderError(
        "Google Drive returned an invalid object list.",
      );
    }
    const files = recordOf(body)?.files;
    if (!Array.isArray(files)) {
      throw new SyncProviderError(
        "Google Drive returned an invalid object list.",
      );
    }
    const result: DriveFile[] = [];
    objectFiles.clear();
    for (const entry of files) {
      const file = fileFrom(entry);
      if (file?.name !== undefined && isSyncObjectKey(file.name)) {
        result.push(file);
        objectFiles.set(file.name, file);
      }
    }
    return result;
  }

  async function findObjectFile(key: string): Promise<DriveFile | undefined> {
    const cached = objectFiles.get(key);
    if (cached !== undefined) {
      return cached;
    }
    await listObjectFiles();
    return objectFiles.get(key);
  }

  return {
    async read(): Promise<RemoteSyncSnapshot | undefined> {
      const file = await findFile();
      if (file === undefined) {
        return undefined;
      }
      const url = new URL(`${DRIVE_FILES}/${encodeURIComponent(file.id)}`);
      url.searchParams.set("alt", "media");
      const response = await send(url.toString(), { method: "GET" });
      if (response.status === 404) {
        return undefined;
      }
      requireSuccess(response);
      const payload = await response.text();
      // An interrupted create can leave an empty placeholder. Treat it as
      // absent so the next run overwrites it instead of failing decryption.
      if (payload.length === 0) {
        return undefined;
      }
      return { revision: requireRevision(file), payload };
    },

    async write(
      payload: string,
      writeOptions: SyncWriteOptions = {},
    ): Promise<RemoteSyncSnapshot> {
      if (payload.length === 0) {
        return configurationError(
          "A synchronization payload is required before upload.",
        );
      }
      const expected = writeOptions.expectedRevision;
      const existing = await findFile();
      if (expected !== undefined && existing === undefined) {
        throw new SyncProviderConflictError(
          "The remote synchronization document no longer exists.",
        );
      }
      if (existing === undefined) {
        const created = await createFile();
        return uploadContent(created.id, payload, undefined);
      }
      return uploadContent(existing.id, payload, expected);
    },

    objects: {
      async list(): Promise<readonly string[]> {
        const files = await listObjectFiles();
        return files
          .map((file) => file.name ?? "")
          .filter((name) => name.length > 0)
          .sort();
      },

      async read(key: string): Promise<RemoteSyncSnapshot | undefined> {
        const file = await findObjectFile(key);
        if (file === undefined) {
          return undefined;
        }
        const url = new URL(`${DRIVE_FILES}/${encodeURIComponent(file.id)}`);
        url.searchParams.set("alt", "media");
        const response = await send(url.toString(), { method: "GET" });
        if (response.status === 404) {
          return undefined;
        }
        requireSuccess(response);
        const payload = await response.text();
        if (payload.length === 0) {
          return undefined;
        }
        return { revision: requireRevision(file), payload };
      },

      async write(
        key: string,
        payload: string,
        _writeOptions: SyncWriteOptions = {},
      ): Promise<RemoteSyncSnapshot> {
        if (!isSyncObjectKey(key)) {
          return configurationError("The Google Drive object key is invalid.");
        }
        if (payload.length === 0) {
          return configurationError(
            "A synchronization payload is required before upload.",
          );
        }
        // Keys are never reused, so an existing name is a collision.
        if ((await findObjectFile(key)) !== undefined) {
          throw new SyncProviderConflictError(
            "That Google Drive object already exists.",
            409,
          );
        }
        const created = await createFile(key);
        const uploaded = await uploadContent(created.id, payload, undefined);
        objectFiles.set(key, {
          id: created.id,
          name: key,
          etag: uploaded.revision,
        });
        return uploaded;
      },

      async remove(key: string): Promise<void> {
        if (!isSyncObjectKey(key)) {
          return configurationError("The Google Drive object key is invalid.");
        }
        const file = await findObjectFile(key);
        if (file === undefined) {
          return;
        }
        const url = new URL(`${DRIVE_FILES}/${encodeURIComponent(file.id)}`);
        const response = await send(url.toString(), { method: "DELETE" });
        if (response.status === 404) {
          objectFiles.delete(key);
          return;
        }
        requireSuccess(response);
        objectFiles.delete(key);
      },
    },
  };
}
