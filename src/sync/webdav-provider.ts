import { encodeBase64 } from "./base64";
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

const DEFAULT_TIMEOUT_MS = 30_000;
const PROPFIND_BODY =
  '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:getetag/></d:prop></d:propfind>';

export interface WebDavSyncProviderOptions {
  /** Full HTTPS URL of the synchronization document, not a directory. */
  readonly url: string;
  /** Runtime credentials. WebDAV has no OAuth session to persist. */
  readonly username?: string;
  readonly password?: string;
  /** Test seam for injecting a mock transport. */
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
}

function configurationError(message: string): never {
  throw new SyncProviderConfigurationError(message);
}

function endpointFrom(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return configurationError("The WebDAV URL is invalid.");
  }
  if (url.protocol !== "https:") {
    return configurationError("WebDAV synchronization requires an HTTPS URL.");
  }
  if (url.username !== "" || url.password !== "") {
    return configurationError(
      "Do not put WebDAV credentials in the URL. Pass them separately.",
    );
  }
  return url.toString();
}

function basicAuthorization(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  return `Basic ${encodeBase64(bytes)}`;
}

function etagOf(response: Response): string | undefined {
  const value = response.headers.get("etag");
  return value === null || value.trim() === "" ? undefined : value;
}

/**
 * Objects live beside the configured document in `<document>.objects/`. This
 * keeps every vault isolated without a second user setting.
 */
function objectDirectory(endpoint: string): URL {
  const url = new URL(endpoint);
  url.pathname = `${url.pathname.replace(/\/+$/, "")}.objects/`;
  url.search = "";
  url.hash = "";
  return url;
}

function hrefsFrom(xml: string): string[] {
  const Parser = globalThis.DOMParser;
  if (typeof Parser === "function") {
    const document = new Parser().parseFromString(xml, "application/xml");
    const elements = document.getElementsByTagNameNS("*", "href");
    if (elements.length > 0) {
      return Array.from(elements, (element) => element.textContent ?? "");
    }
  }
  // Node tests have no DOMParser. WebDAV multistatus uses the href element
  // regardless of namespace prefix, so this stays narrow on purpose.
  return [
    ...xml.matchAll(
      /<(?:[A-Za-z0-9_.-]+:)?href[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_.-]+:)?href>/gi,
    ),
  ].map((match) => decodeXmlText(match[1] ?? ""));
}

function decodeXmlText(value: string): string {
  return value.replace(
    /&(#x[0-9A-Fa-f]+|#\d+|amp|lt|gt|quot|apos);/g,
    (match, entity: string) => {
      if (entity === "amp") return "&";
      if (entity === "lt") return "<";
      if (entity === "gt") return ">";
      if (entity === "quot") return '"';
      if (entity === "apos") return "'";
      const code =
        entity.startsWith("#x") || entity.startsWith("#X")
          ? Number.parseInt(entity.slice(2), 16)
          : Number.parseInt(entity.slice(1), 10);
      // A server controls this XML. Keep an invalid character reference
      // literal instead of letting String.fromCodePoint throw and abort the
      // whole listing.
      if (
        !Number.isInteger(code) ||
        code < 0 ||
        code > 0x10ffff ||
        (code >= 0xd800 && code <= 0xdfff)
      ) {
        return match;
      }
      return String.fromCodePoint(code);
    },
  );
}

function objectKeyFrom(href: string, base: URL): string | undefined {
  let url: URL;
  try {
    url = new URL(href, base);
  } catch {
    return undefined;
  }
  const segment = url.pathname.split("/").filter(Boolean).at(-1);
  if (segment === undefined) {
    return undefined;
  }
  let key: string;
  try {
    key = decodeURIComponent(segment);
  } catch {
    return undefined;
  }
  return isSyncObjectKey(key) ? key : undefined;
}

/**
 * Stores one encrypted synchronization document on a WebDAV server, plus
 * append-only encrypted segments in `<document>.objects/` for delta uploads.
 *
 * Server requirements:
 * - HTTPS.
 * - GET/PUT/HEAD on the document URL.
 * - PROPFIND/MKCOL/GET/PUT/DELETE on the object directory for delta uploads.
 * - An `ETag` header on GET/PUT/HEAD responses so uploads can be
 *   revision-guarded with `If-Match`.
 *
 * Credentials are supplied at runtime and sent only in the Authorization
 * header. They are never stored by the adapter or included in errors.
 */
export function createWebDavSyncProvider(
  options: WebDavSyncProviderOptions,
): SyncProvider {
  const endpoint = endpointFrom(options.url);
  if ((options.username === undefined) !== (options.password === undefined)) {
    return configurationError(
      "WebDAV credentials require both a username and a password.",
    );
  }
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
    return configurationError("The WebDAV timeout must be a positive integer.");
  }
  const authorization =
    options.username === undefined || options.password === undefined
      ? undefined
      : basicAuthorization(options.username, options.password);
  const doFetch: typeof fetch =
    options.fetch ?? ((input, init) => globalThis.fetch(input, init));

  const objectBase = objectDirectory(endpoint);
  let directoryReady = false;

  function headers(extra: Record<string, string> = {}): Headers {
    const result = new Headers(extra);
    if (authorization !== undefined) {
      result.set("authorization", authorization);
    }
    return result;
  }

  async function send(
    target: string,
    method: string,
    requestHeaders: Headers,
    body?: string,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await doFetch(target, {
        method,
        headers: requestHeaders,
        signal: controller.signal,
        cache: "no-store",
        ...(body === undefined ? {} : { body }),
      });
    } catch {
      throw new SyncProviderNetworkError(
        "WebDAV request failed. Check the server URL, network connection, and credentials.",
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
        "WebDAV authentication failed.",
        response.status,
      );
    }
    if (response.status === 409 || response.status === 412) {
      throw new SyncProviderConflictError(
        "The remote synchronization document changed before this request.",
        response.status,
      );
    }
    throw new SyncProviderError(
      `WebDAV request failed with status ${response.status}.`,
      response.status,
    );
  }

  async function revisionOfAt(
    target: string,
    initial: Response,
  ): Promise<string> {
    const direct = etagOf(initial);
    if (direct !== undefined) {
      return direct;
    }
    const head = await send(target, "HEAD", headers());
    requireSuccess(head);
    const fallback = etagOf(head);
    if (fallback === undefined) {
      throw new SyncProviderError(
        "The WebDAV server did not return an ETag, so revisions cannot be tracked.",
      );
    }
    return fallback;
  }

  function objectUrl(key: string): string {
    if (!isSyncObjectKey(key)) {
      return configurationError("The WebDAV object key is invalid.");
    }
    return new URL(encodeURIComponent(key), objectBase).toString();
  }

  async function ensureDirectory(): Promise<void> {
    if (directoryReady) {
      return;
    }
    const response = await send(objectBase.toString(), "MKCOL", headers());
    // 405 means another run or device already created the directory.
    if (response.status !== 405) {
      requireSuccess(response);
    }
    directoryReady = true;
  }

  return {
    async read(): Promise<RemoteSyncSnapshot | undefined> {
      const response = await send(endpoint, "GET", headers());
      if (response.status === 404) {
        return undefined;
      }
      requireSuccess(response);
      const payload = await response.text();
      // An interrupted upload can leave an empty document. Treat it as absent
      // so a later run can recover instead of failing to decrypt it.
      if (payload.length === 0) {
        return undefined;
      }
      const revision = await revisionOfAt(endpoint, response);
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
      const requestHeaders = headers({
        "content-type": "application/octet-stream",
      });
      if (writeOptions.expectedRevision !== undefined) {
        requestHeaders.set("if-match", writeOptions.expectedRevision);
      }
      const response = await send(endpoint, "PUT", requestHeaders, payload);
      requireSuccess(response);
      const revision = await revisionOfAt(endpoint, response);
      return { revision, payload };
    },

    objects: {
      async list(): Promise<readonly string[]> {
        const response = await send(
          objectBase.toString(),
          "PROPFIND",
          headers({ depth: "1", "content-type": "application/xml" }),
          PROPFIND_BODY,
        );
        // A missing collection means no segments yet.
        if (response.status === 404 || response.status === 409) {
          return [];
        }
        requireSuccess(response);
        const keys = new Set<string>();
        for (const href of hrefsFrom(await response.text())) {
          const key = objectKeyFrom(href, objectBase);
          if (key !== undefined) {
            keys.add(key);
          }
        }
        return [...keys].sort();
      },

      async read(key: string): Promise<RemoteSyncSnapshot | undefined> {
        const target = objectUrl(key);
        const response = await send(target, "GET", headers());
        if (response.status === 404) {
          return undefined;
        }
        requireSuccess(response);
        const payload = await response.text();
        if (payload.length === 0) {
          return undefined;
        }
        return { revision: await revisionOfAt(target, response), payload };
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
        const target = objectUrl(key);
        await ensureDirectory();
        const response = await send(
          target,
          "PUT",
          headers({
            "content-type": "application/octet-stream",
            // Keys are never reused, so an existing object is a collision, not
            // an update.
            "if-none-match": "*",
          }),
          payload,
        );
        requireSuccess(response);
        return { revision: await revisionOfAt(target, response), payload };
      },

      async remove(key: string): Promise<void> {
        const target = objectUrl(key);
        const response = await send(target, "DELETE", headers());
        if (response.status === 404) {
          return;
        }
        requireSuccess(response);
      },
    },
  };
}
