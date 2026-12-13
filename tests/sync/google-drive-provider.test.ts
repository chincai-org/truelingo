import { describe, expect, it } from "vitest";
import { createGoogleDriveSyncProvider } from "../../src/sync/google-drive-provider";
import {
  SyncProviderAuthError,
  SyncProviderConfigurationError,
  SyncProviderConflictError,
  SyncProviderNetworkError,
} from "../../src/sync/provider";

interface DriveState {
  id: string;
  etag: string;
  payload?: string;
}

interface Recorded {
  readonly method: string;
  readonly url: URL;
  readonly headers: Headers;
  readonly body?: string;
}

function driveServer(initial?: DriveState) {
  let file = initial;
  let counter = initial === undefined ? 0 : 1;
  const requests: Recorded[] = [];

  const fetchImpl = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input.toString());
    const method = init?.method ?? "GET";
    requests.push({
      method,
      url,
      headers: new Headers(init?.headers),
      ...(typeof init?.body === "string" ? { body: init.body } : {}),
    });

    if (url.pathname === "/drive/v3/files" && method === "GET") {
      return Response.json({
        files:
          file === undefined
            ? []
            : [{ id: file.id, etag: file.etag, version: String(counter) }],
      });
    }

    if (url.pathname === "/drive/v3/files" && method === "POST") {
      counter += 1;
      file = { id: "file-1", etag: `"rev-${counter}"` };
      return Response.json({ id: file.id, etag: file.etag, version: counter });
    }

    if (
      url.pathname === "/upload/drive/v3/files/file-1" &&
      method === "PATCH"
    ) {
      const expected = new Headers(init?.headers).get("if-match");
      if (file === undefined) {
        return new Response(null, { status: 404 });
      }
      if (expected !== null && expected !== file.etag) {
        return new Response(null, { status: 412 });
      }
      counter += 1;
      file = {
        id: file.id,
        etag: `"rev-${counter}"`,
        payload: typeof init?.body === "string" ? init.body : "",
      };
      return Response.json({ id: file.id, etag: file.etag, version: counter });
    }

    if (url.pathname === "/drive/v3/files/file-1" && method === "GET") {
      if (file?.payload === undefined) {
        return new Response("", { status: 200 });
      }
      return new Response(file.payload, { status: 200 });
    }

    return new Response(null, { status: 405 });
  };

  return {
    fetch: fetchImpl as typeof fetch,
    requests,
    file: () => file,
  };
}

function provider(fetchImpl: typeof fetch) {
  return createGoogleDriveSyncProvider({
    accessToken: async () => "access-token",
    fetch: fetchImpl,
  });
}

describe("Google Drive object storage", () => {
  interface ObjectFile {
    readonly id: string;
    readonly name: string;
    etag: string;
    payload?: string;
  }

  function driveObjectServer() {
    const files = new Map<string, ObjectFile>();
    let counter = 0;
    const requests: Recorded[] = [];

    const seed = (name: string, payload: string) => {
      counter += 1;
      const file = {
        id: `obj-${counter}`,
        name,
        etag: `"obj-${counter}"`,
        payload,
      };
      files.set(file.id, file);
    };

    const fetchImpl = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = new URL(typeof input === "string" ? input : input.toString());
      const method = init?.method ?? "GET";
      requests.push({
        method,
        url,
        headers: new Headers(init?.headers),
        ...(typeof init?.body === "string" ? { body: init.body } : {}),
      });

      if (url.pathname === "/drive/v3/files" && method === "GET") {
        return Response.json({
          files: [...files.values()].map((file) => ({
            id: file.id,
            name: file.name,
            etag: file.etag,
            version: file.id,
          })),
        });
      }

      if (url.pathname === "/drive/v3/files" && method === "POST") {
        const body = JSON.parse(String(init?.body)) as { name: string };
        counter += 1;
        const file = {
          id: `obj-${counter}`,
          name: body.name,
          etag: `"obj-${counter}"`,
        };
        files.set(file.id, file);
        return Response.json({
          id: file.id,
          etag: file.etag,
          version: counter,
        });
      }

      if (
        url.pathname.startsWith("/upload/drive/v3/files/") &&
        method === "PATCH"
      ) {
        const id = decodeURIComponent(url.pathname.split("/").at(-1) ?? "");
        const file = files.get(id);
        if (file === undefined) {
          return new Response(null, { status: 404 });
        }
        counter += 1;
        file.etag = `"obj-${counter}"`;
        file.payload = typeof init?.body === "string" ? init.body : "";
        return Response.json({
          id: file.id,
          name: file.name,
          etag: file.etag,
          version: counter,
        });
      }

      if (url.pathname.startsWith("/drive/v3/files/") && method === "GET") {
        const id = decodeURIComponent(url.pathname.split("/").at(-1) ?? "");
        const file = files.get(id);
        if (file?.payload === undefined) {
          return new Response("", { status: 200 });
        }
        return new Response(file.payload, { status: 200 });
      }

      if (url.pathname.startsWith("/drive/v3/files/") && method === "DELETE") {
        const id = decodeURIComponent(url.pathname.split("/").at(-1) ?? "");
        files.delete(id);
        return new Response(null, { status: 204 });
      }

      return new Response(null, { status: 405 });
    };

    return { fetch: fetchImpl as typeof fetch, requests, seed, files };
  }

  function objectStore(fetchImpl: typeof fetch) {
    const store = provider(fetchImpl).objects;
    if (store === undefined) {
      throw new Error("Google Drive must expose object storage.");
    }
    return store;
  }

  it("lists object files in the app-data folder and reads one by name", async () => {
    const server = driveObjectServer();
    server.seed("segment_one", "first");
    server.seed("snapshot_two", "second");
    server.seed("notes.txt", "ignored");
    const store = objectStore(server.fetch);

    expect(await store.list()).toEqual(["segment_one", "snapshot_two"]);
    expect(await store.read("segment_one")).toEqual({
      revision: '"obj-1"',
      payload: "first",
    });
    const media = server.requests.find(
      (request) =>
        request.method === "GET" &&
        request.url.searchParams.get("alt") === "media",
    );
    expect(media).toBeDefined();
    expect(server.requests[0]?.url.searchParams.get("spaces")).toBe(
      "appDataFolder",
    );
  });

  it("creates an object file and uploads its encrypted payload", async () => {
    const server = driveObjectServer();
    const store = objectStore(server.fetch);

    await expect(
      store.write("segment_new", "ciphertext"),
    ).resolves.toMatchObject({ payload: "ciphertext" });

    const create = server.requests.find((request) => request.method === "POST");
    expect(JSON.parse(create?.body ?? "{}")).toMatchObject({
      name: "segment_new",
      parents: ["appDataFolder"],
    });
    const put = server.requests.find((request) => request.method === "PATCH");
    expect(put?.body).toBe("ciphertext");
    expect(await store.list()).toEqual(["segment_new"]);
  });

  it("rejects a duplicate key and an invalid object name", async () => {
    const server = driveObjectServer();
    server.seed("segment_one", "first");
    const store = objectStore(server.fetch);

    await expect(store.write("segment_one", "second")).rejects.toThrow(
      SyncProviderConflictError,
    );
    await expect(store.write("../segment", "payload")).rejects.toThrow(
      SyncProviderConfigurationError,
    );
    await expect(store.write("segment_two", "")).rejects.toThrow(
      SyncProviderConfigurationError,
    );
  });

  it("removes an object and tolerates a missing key", async () => {
    const server = driveObjectServer();
    server.seed("segment_one", "first");
    const store = objectStore(server.fetch);

    await store.remove("segment_one");
    await store.remove("segment_missing");

    expect(server.files.size).toBe(0);
    expect(
      server.requests.filter((request) => request.method === "DELETE"),
    ).toHaveLength(1);
  });
});

describe("Google Drive provider", () => {
  it("searches the app-data folder and returns undefined when absent", async () => {
    const server = driveServer();
    const snapshot = await provider(server.fetch).read();

    expect(snapshot).toBeUndefined();
    expect(server.requests[0]?.url.searchParams.get("spaces")).toBe(
      "appDataFolder",
    );
    expect(server.requests[0]?.url.searchParams.get("q")).toContain(
      "truelingo-sync.enc",
    );
    expect(server.requests[0]?.headers.get("authorization")).toBe(
      "Bearer access-token",
    );
  });

  it("reads an existing encrypted document with its ETag revision", async () => {
    const server = driveServer({
      id: "file-1",
      etag: '"rev-1"',
      payload: "ciphertext",
    });

    await expect(provider(server.fetch).read()).resolves.toEqual({
      revision: '"rev-1"',
      payload: "ciphertext",
    });
  });

  it("creates the file and uploads the first payload", async () => {
    const server = driveServer();

    await expect(provider(server.fetch).write("ciphertext")).resolves.toEqual({
      revision: '"rev-2"',
      payload: "ciphertext",
    });
    expect(server.requests.map((request) => request.method)).toEqual([
      "GET",
      "POST",
      "PATCH",
    ]);
    expect(server.file()).toMatchObject({ payload: "ciphertext" });
  });

  it("updates an existing file with a revision guard", async () => {
    const server = driveServer({
      id: "file-1",
      etag: '"rev-1"',
      payload: "old",
    });

    await expect(
      provider(server.fetch).write("new", { expectedRevision: '"rev-1"' }),
    ).resolves.toMatchObject({ payload: "new" });
    const patch = server.requests.find((request) => request.method === "PATCH");
    expect(patch?.headers.get("if-match")).toBe('"rev-1"');
  });

  it("maps a stale revision to a conflict", async () => {
    const server = driveServer({
      id: "file-1",
      etag: '"rev-2"',
      payload: "remote",
    });

    await expect(
      provider(server.fetch).write("local", { expectedRevision: '"rev-1"' }),
    ).rejects.toThrow(SyncProviderConflictError);
  });

  it("treats an interrupted empty create as absent", async () => {
    const server = driveServer({ id: "file-1", etag: '"rev-1"' });
    await expect(provider(server.fetch).read()).resolves.toBeUndefined();
  });

  it("maps authorization failures", async () => {
    const fetchImpl = (async () =>
      new Response(null, { status: 401 })) as typeof fetch;
    await expect(provider(fetchImpl).read()).rejects.toThrow(
      SyncProviderAuthError,
    );
  });

  it("maps transport failures", async () => {
    const fetchImpl: typeof fetch = async () => {
      throw new TypeError("offline");
    };
    await expect(provider(fetchImpl).read()).rejects.toThrow(
      SyncProviderNetworkError,
    );
  });

  it("rejects an empty payload", async () => {
    const server = driveServer();
    await expect(provider(server.fetch).write("")).rejects.toThrow(
      SyncProviderConfigurationError,
    );
  });

  it("requires an ETag for revision tracking", async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = new URL(typeof input === "string" ? input : input.toString());
      if (url.pathname === "/drive/v3/files") {
        return Response.json({ files: [{ id: "file-1" }] });
      }
      return new Response("ciphertext", { status: 200 });
    }) as typeof fetch;

    await expect(provider(fetchImpl).read()).rejects.toThrow(/ETag|revision/i);
  });

  it("uses a configurable file name", async () => {
    const server = driveServer();
    const snapshot = await createGoogleDriveSyncProvider({
      accessToken: async () => "token",
      fileName: "custom.enc",
      fetch: server.fetch,
    }).read();

    expect(snapshot).toBeUndefined();
    expect(server.requests[0]?.url.searchParams.get("q")).toContain(
      "custom.enc",
    );
  });
});
