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

const DROPBOX_CREATE_FOLDER =
  "https://api.dropboxapi.com/2/files/create_folder_v2";
const DROPBOX_DELETE = "https://api.dropboxapi.com/2/files/delete_v2";
const DROPBOX_DOWNLOAD = "https://content.dropboxapi.com/2/files/download";
const DROPBOX_LIST = "https://api.dropboxapi.com/2/files/list_folder";
const DROPBOX_UPLOAD = "https://content.dropboxapi.com/2/files/upload";
const DEFAULT_PATH = "/truelingo/sync.enc";
const DEFAULT_TIMEOUT_MS = 30_000;

export interface DropboxSyncProviderOptions {
  /** Short-lived OAuth access token. The token manager handles refresh. */
  readonly accessToken: () => Promise<string>;
  /** Dropbox path, beginning with a slash. */
  readonly path?: string;
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
}

function configurationError(message: string): never {
  throw new SyncProviderConfigurationError(message);
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function revisionOf(value: unknown): string | undefined {
  const record = recordOf(value);
  const rev = record?.rev;
  return typeof rev === "string" && rev.length > 0 ? rev : undefined;
}

function resultHeader(response: Response): unknown {
  const raw = response.headers.get("dropbox-api-result");
  if (raw === null) {
    return undefined;
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Stores one encrypted synchronization document in Dropbox plus append-only
 * encrypted objects under `<path>.objects/`. Revisions are Dropbox `rev`
 * values; update mode rejects a stale revision instead of overwriting it.
 * Object keys use add mode. Tokens are supplied at runtime and never stored
 * here.
 */
export function createDropboxSyncProvider(
  options: DropboxSyncProviderOptions,
): SyncProvider {
  const path = options.path ?? DEFAULT_PATH;
  if (
    path.length < 2 ||
    !path.startsWith("/") ||
    path.endsWith("/") ||
    path.includes("\0")
  ) {
    return configurationError(
      "The Dropbox path must name a file and begin with a slash.",
    );
  }
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
    return configurationError(
      "The Dropbox timeout must be a positive integer.",
    );
  }
  const doFetch: typeof fetch =
    options.fetch ?? ((input, init) => globalThis.fetch(input, init));

  const objectDirectory = `${path}.objects`;
  const knownFolders = new Set<string>();

  function parentPath(value: string): string {
    const index = value.lastIndexOf("/");
    return index <= 0 ? "" : value.slice(0, index);
  }

  /**
   * Dropbox upload does not create missing parent folders. Create each level in
   * order and treat an existing folder as success. A folder path is cached for
   * the lifetime of the provider instance.
   */
  async function ensureFolder(folder: string): Promise<void> {
    if (folder === "" || knownFolders.has(folder)) {
      return;
    }
    const parent = parentPath(folder);
    if (parent !== "") {
      await ensureFolder(parent);
    }
    const response = await send(DROPBOX_CREATE_FOLDER, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: folder, autorename: false }),
    });
    if (response.status === 409) {
      // The folder already exists, or another device created it concurrently.
      knownFolders.add(folder);
      return;
    }
    requireSuccess(response);
    knownFolders.add(folder);
  }

  function objectPath(key: string): string {
    if (!isSyncObjectKey(key)) {
      return configurationError("The Dropbox object key is invalid.");
    }
    return `${objectDirectory}/${key}`;
  }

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
        "Dropbox request failed. Check the network connection and authorization.",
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
        "Dropbox authorization failed.",
        response.status,
      );
    }
    if (response.status === 409) {
      throw new SyncProviderConflictError(
        "The Dropbox synchronization document changed before this request.",
        response.status,
      );
    }
    throw new SyncProviderError(
      `Dropbox request failed with status ${response.status}.`,
      response.status,
    );
  }

  return {
    async read(): Promise<RemoteSyncSnapshot | undefined> {
      const response = await send(DROPBOX_DOWNLOAD, {
        method: "POST",
        headers: {
          "dropbox-api-arg": JSON.stringify({ path }),
        },
      });
      if (response.status === 409) {
        return undefined;
      }
      requireSuccess(response);
      const revision = revisionOf(resultHeader(response));
      if (revision === undefined) {
        throw new SyncProviderError(
          "Dropbox did not return a revision for the synchronization document.",
        );
      }
      const payload = await response.text();
      if (payload.length === 0) {
        return undefined;
      }
      return { revision, payload };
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
      const parent = parentPath(path);
      if (parent !== "") {
        await ensureFolder(parent);
      }
      const mode =
        expected === undefined
          ? "overwrite"
          : { ".tag": "update" as const, update: expected };
      const response = await send(DROPBOX_UPLOAD, {
        method: "POST",
        headers: {
          "content-type": "application/octet-stream",
          "dropbox-api-arg": JSON.stringify({
            path,
            mode,
            autorename: false,
            mute: true,
          }),
        },
        body: payload,
      });
      requireSuccess(response);
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        throw new SyncProviderError(
          "Dropbox returned an invalid upload response.",
        );
      }
      const revision = revisionOf(body);
      if (revision === undefined) {
        throw new SyncProviderError(
          "Dropbox did not return a revision for the uploaded document.",
        );
      }
      return { revision, payload };
    },

    objects: {
      async list(): Promise<readonly string[]> {
        const response = await send(DROPBOX_LIST, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ path: objectDirectory }),
        });
        // A missing object directory means no segments yet. Uploading creates
        // parent folders automatically.
        if (response.status === 409) {
          return [];
        }
        requireSuccess(response);
        let body: unknown;
        try {
          body = await response.json();
        } catch {
          throw new SyncProviderError(
            "Dropbox returned an invalid object list.",
          );
        }
        const entries = recordOf(body)?.entries;
        if (!Array.isArray(entries)) {
          throw new SyncProviderError(
            "Dropbox returned an invalid object list.",
          );
        }
        const keys = new Set<string>();
        for (const entry of entries) {
          const record = recordOf(entry);
          const name = record?.name;
          if (
            record?.[".tag"] === "file" &&
            typeof name === "string" &&
            isSyncObjectKey(name)
          ) {
            keys.add(name);
          }
        }
        return [...keys].sort();
      },

      async read(key: string): Promise<RemoteSyncSnapshot | undefined> {
        const response = await send(DROPBOX_DOWNLOAD, {
          method: "POST",
          headers: {
            "dropbox-api-arg": JSON.stringify({ path: objectPath(key) }),
          },
        });
        if (response.status === 409) {
          return undefined;
        }
        requireSuccess(response);
        const revision = revisionOf(resultHeader(response));
        if (revision === undefined) {
          throw new SyncProviderError(
            "Dropbox did not return a revision for a synchronization object.",
          );
        }
        const payload = await response.text();
        if (payload.length === 0) {
          return undefined;
        }
        return { revision, payload };
      },

      async write(
        key: string,
        payload: string,
        _writeOptions: SyncWriteOptions = {},
      ): Promise<RemoteSyncSnapshot> {
        if (payload.length === 0) {
          return configurationError(
            "A synchronization payload is required before upload.",
          );
        }
        await ensureFolder(objectDirectory);
        const response = await send(DROPBOX_UPLOAD, {
          method: "POST",
          headers: {
            "content-type": "application/octet-stream",
            "dropbox-api-arg": JSON.stringify({
              path: objectPath(key),
              // Keys are never reused. Add mode rejects an existing path
              // instead of silently overwriting another run.
              mode: "add",
              autorename: false,
              mute: true,
            }),
          },
          body: payload,
        });
        requireSuccess(response);
        let body: unknown;
        try {
          body = await response.json();
        } catch {
          throw new SyncProviderError(
            "Dropbox returned an invalid object upload response.",
          );
        }
        const revision = revisionOf(body);
        if (revision === undefined) {
          throw new SyncProviderError(
            "Dropbox did not return a revision for the uploaded object.",
          );
        }
        return { revision, payload };
      },

      async remove(key: string): Promise<void> {
        const response = await send(DROPBOX_DELETE, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ path: objectPath(key) }),
        });
        if (response.status === 409) {
          return;
        }
        requireSuccess(response);
      },
    },
  };
}
