import { describe, expect, it } from "vitest";
import {
  SyncProviderAuthError,
  SyncProviderConfigurationError,
  SyncProviderConflictError,
  SyncProviderNetworkError,
} from "../../src/sync/provider";
import { createWebDavSyncProvider } from "../../src/sync/webdav-provider";

const URL = "https://dav.example.test/truelingo/sync.json";
const PAYLOAD = '{"version":1,"ciphertext":"abc"}';
const ETAG = '"rev-1"';

interface RecordedRequest {
  readonly url: string;
  readonly method: string;
  readonly headers: Headers;
  readonly body?: string;
}

function fakeFetch(
  handler: (request: RecordedRequest) => Response | Promise<Response>,
): { fetch: typeof fetch; requests: RecordedRequest[] } {
  const requests: RecordedRequest[] = [];
  const fetchImpl = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const request: RecordedRequest = {
      url: typeof input === "string" ? input : input.toString(),
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      ...(typeof init?.body === "string" ? { body: init.body } : {}),
    };
    requests.push(request);
    return handler(request);
  };
  return { fetch: fetchImpl as typeof fetch, requests };
}

function provider(
  fetchImpl: typeof fetch,
  options: { username?: string; password?: string } = {},
) {
  return createWebDavSyncProvider({
    url: URL,
    fetch: fetchImpl,
    ...options,
  });
}

describe("WebDAV provider configuration", () => {
  it("requires HTTPS", () => {
    expect(() =>
      createWebDavSyncProvider({ url: "http://dav.example.test/sync.json" }),
    ).toThrow(SyncProviderConfigurationError);
  });

  it("rejects credentials embedded in the URL", () => {
    expect(() =>
      createWebDavSyncProvider({
        url: "https://user:secret@dav.example.test/sync.json",
      }),
    ).toThrow(/credentials/i);
  });

  it("requires both or neither basic-auth fields", () => {
    expect(() =>
      createWebDavSyncProvider({ url: URL, username: "user" }),
    ).toThrow(SyncProviderConfigurationError);
  });
});

describe("WebDAV read", () => {
  it("returns undefined when the document does not exist", async () => {
    const { fetch } = fakeFetch(() => new Response(null, { status: 404 }));

    expect(await provider(fetch).read()).toBeUndefined();
  });

  it("treats an empty document as absent after an interrupted upload", async () => {
    const { fetch } = fakeFetch(
      () => new Response("", { status: 200, headers: { etag: ETAG } }),
    );

    expect(await provider(fetch).read()).toBeUndefined();
  });

  it("reads the payload and ETag and sends runtime credentials", async () => {
    const { fetch, requests } = fakeFetch(
      () =>
        new Response(PAYLOAD, {
          status: 200,
          headers: { etag: ETAG },
        }),
    );

    const snapshot = await provider(fetch, {
      username: "user",
      password: "pass",
    }).read();

    expect(snapshot).toEqual({ revision: ETAG, payload: PAYLOAD });
    expect(requests[0]?.method).toBe("GET");
    expect(requests[0]?.headers.get("authorization")).toBe(
      "Basic dXNlcjpwYXNz",
    );
  });

  it("falls back to HEAD when a GET response omits the ETag", async () => {
    const { fetch, requests } = fakeFetch((request) =>
      request.method === "HEAD"
        ? new Response(null, { status: 200, headers: { etag: ETAG } })
        : new Response(PAYLOAD, { status: 200 }),
    );

    const snapshot = await provider(fetch).read();

    expect(snapshot).toEqual({ revision: ETAG, payload: PAYLOAD });
    expect(requests.map((request) => request.method)).toEqual(["GET", "HEAD"]);
  });

  it("rejects a response without any revision", async () => {
    const { fetch } = fakeFetch(() => new Response(PAYLOAD, { status: 200 }));

    await expect(provider(fetch).read()).rejects.toThrow(/ETag/i);
  });

  it("maps authentication failures", async () => {
    const { fetch } = fakeFetch(() => new Response(null, { status: 401 }));

    await expect(provider(fetch).read()).rejects.toThrow(SyncProviderAuthError);
  });

  it("maps network failures without leaking credentials", async () => {
    const { fetch } = fakeFetch(() => {
      throw new TypeError("connect ECONNREFUSED");
    });
    const adapter = provider(fetch, {
      username: "user",
      password: "super-secret",
    });

    await expect(adapter.read()).rejects.toThrow(SyncProviderNetworkError);
    await expect(adapter.read()).rejects.not.toThrow(/super-secret/);
  });
});

describe("WebDAV write", () => {
  it("uploads the encrypted payload and returns the new revision", async () => {
    const { fetch, requests } = fakeFetch(
      () =>
        new Response(null, {
          status: 201,
          headers: { etag: '"rev-2"' },
        }),
    );

    const snapshot = await provider(fetch).write(PAYLOAD);

    expect(snapshot).toEqual({ revision: '"rev-2"', payload: PAYLOAD });
    expect(requests[0]?.method).toBe("PUT");
    expect(requests[0]?.body).toBe(PAYLOAD);
    expect(requests[0]?.headers.get("if-match")).toBeNull();
  });

  it("guards an upload with the expected revision", async () => {
    const { fetch, requests } = fakeFetch(
      () =>
        new Response(null, {
          status: 200,
          headers: { etag: '"rev-2"' },
        }),
    );

    await provider(fetch).write(PAYLOAD, { expectedRevision: ETAG });

    expect(requests[0]?.headers.get("if-match")).toBe(ETAG);
  });

  it("maps a stale revision to a conflict", async () => {
    const { fetch } = fakeFetch(() => new Response(null, { status: 412 }));

    await expect(
      provider(fetch).write(PAYLOAD, { expectedRevision: ETAG }),
    ).rejects.toThrow(SyncProviderConflictError);
  });

  it("falls back to HEAD when a PUT response omits the ETag", async () => {
    const { fetch, requests } = fakeFetch((request) =>
      request.method === "HEAD"
        ? new Response(null, { status: 200, headers: { etag: '"rev-3"' } })
        : new Response(null, { status: 204 }),
    );

    const snapshot = await provider(fetch).write(PAYLOAD);

    expect(snapshot.revision).toBe('"rev-3"');
    expect(requests.map((request) => request.method)).toEqual(["PUT", "HEAD"]);
  });

  it("rejects an empty payload", async () => {
    const { fetch } = fakeFetch(() => new Response(null, { status: 204 }));

    await expect(provider(fetch).write("")).rejects.toThrow(
      SyncProviderConfigurationError,
    );
  });
});

describe("WebDAV object storage", () => {
  const OBJECT_DIR = "https://dav.example.test/truelingo/sync.json.objects/";

  function store(fetchImpl: typeof fetch) {
    const objects = provider(fetchImpl).objects;
    if (objects === undefined) {
      throw new Error("WebDAV must expose object storage.");
    }
    return objects;
  }

  it("lists segment keys from PROPFIND and ignores unrelated entries", async () => {
    const { fetch, requests } = fakeFetch(
      () =>
        new Response(
          `<?xml version="1.0"?>
          <d:multistatus xmlns:d="DAV:">
            <d:response><d:href>/truelingo/sync.json.objects/</d:href></d:response>
            <d:response><d:href>/truelingo/sync.json.objects/segment_abc</d:href></d:response>
            <d:response><d:href>https://dav.example.test/truelingo/sync.json.objects/snapshot_def</d:href></d:response>
            <d:response><d:href>/truelingo/sync.json.objects/segment&#95;one</d:href></d:response>
            <d:response><d:href>/truelingo/sync.json.objects/segment_&#x110000;bad</d:href></d:response>
            <d:response><d:href>/truelingo/sync.json.objects/notes.txt</d:href></d:response>
          </d:multistatus>`,
          { status: 207 },
        ),
    );

    expect(await store(fetch).list()).toEqual([
      "segment_abc",
      "segment_one",
      "snapshot_def",
    ]);
    expect(requests[0]?.method).toBe("PROPFIND");
    expect(requests[0]?.url).toBe(OBJECT_DIR);
    expect(requests[0]?.headers.get("depth")).toBe("1");
  });

  it("treats a missing collection as empty", async () => {
    const { fetch } = fakeFetch(() => new Response(null, { status: 404 }));

    expect(await store(fetch).list()).toEqual([]);
  });

  it("creates the collection once and uploads a new object without overwriting", async () => {
    const { fetch, requests } = fakeFetch((request) =>
      request.method === "MKCOL"
        ? new Response(null, { status: 405 })
        : new Response(null, {
            status: 201,
            headers: { etag: '"obj-1"' },
          }),
    );
    const objects = store(fetch);

    const first = await objects.write("segment_one", PAYLOAD);
    const second = await objects.write("segment_two", PAYLOAD);

    expect(first).toEqual({ revision: '"obj-1"', payload: PAYLOAD });
    expect(second.revision).toBe('"obj-1"');
    expect(requests.map((request) => request.method)).toEqual([
      "MKCOL",
      "PUT",
      "PUT",
    ]);
    expect(requests[1]?.url).toBe(`${OBJECT_DIR}segment_one`);
    expect(requests[1]?.headers.get("if-none-match")).toBe("*");
    expect(requests[2]?.url).toBe(`${OBJECT_DIR}segment_two`);
  });

  it("reads an object and maps a missing key to undefined", async () => {
    const { fetch } = fakeFetch((request) =>
      request.url.endsWith("segment_one")
        ? new Response(PAYLOAD, {
            status: 200,
            headers: { etag: '"obj-7"' },
          })
        : new Response(null, { status: 404 }),
    );
    const objects = store(fetch);

    expect(await objects.read("segment_one")).toEqual({
      revision: '"obj-7"',
      payload: PAYLOAD,
    });
    expect(await objects.read("segment_missing")).toBeUndefined();
  });

  it("removes an object and tolerates an already removed key", async () => {
    const { fetch, requests } = fakeFetch(
      () => new Response(null, { status: 404 }),
    );
    const objects = store(fetch);

    await objects.remove("snapshot_one");

    expect(requests[0]?.method).toBe("DELETE");
    expect(requests[0]?.url).toBe(`${OBJECT_DIR}snapshot_one`);
  });

  it("maps a duplicate object key to a conflict", async () => {
    const { fetch } = fakeFetch((request) =>
      request.method === "MKCOL"
        ? new Response(null, { status: 201 })
        : new Response(null, { status: 412 }),
    );

    await expect(store(fetch).write("segment_one", PAYLOAD)).rejects.toThrow(
      SyncProviderConflictError,
    );
  });
});
