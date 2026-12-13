import { describe, expect, it } from "vitest";
import { createDropboxSyncProvider } from "../../src/sync/dropbox-provider";
import {
  SyncProviderAuthError,
  SyncProviderConfigurationError,
  SyncProviderConflictError,
  SyncProviderError,
  SyncProviderNetworkError,
} from "../../src/sync/provider";

interface DropboxState {
  rev: string;
  payload?: string;
}

interface Recorded {
  readonly url: string;
  readonly method: string;
  readonly headers: Headers;
  readonly arg: Record<string, unknown>;
  readonly body?: string;
}

function dropboxServer(initial?: DropboxState) {
  let file = initial;
  let counter = initial === undefined ? 0 : 1;
  const requests: Recorded[] = [];
  const folders = new Set<string>();
  if (initial !== undefined) {
    folders.add("/truelingo");
  }

  const fetchImpl = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = typeof input === "string" ? input : input.toString();
    const headers = new Headers(init?.headers);
    let arg: Record<string, unknown> = {};
    const rawArg = headers.get("dropbox-api-arg");
    if (rawArg !== null) {
      arg = JSON.parse(rawArg) as Record<string, unknown>;
    } else if (typeof init?.body === "string") {
      try {
        arg = JSON.parse(init.body) as Record<string, unknown>;
      } catch {
        arg = {};
      }
    }
    requests.push({
      url,
      method: init?.method ?? "GET",
      headers,
      arg,
      ...(typeof init?.body === "string" ? { body: init.body } : {}),
    });

    const isDownload = url.endsWith("/2/files/download");
    const isUpload = url.endsWith("/2/files/upload");
    const isCreateFolder = url.endsWith("/2/files/create_folder_v2");

    if (isCreateFolder) {
      const path = String(arg.path);
      const parent = path.slice(0, path.lastIndexOf("/"));
      if (folders.has(path) || (parent !== "" && !folders.has(parent))) {
        return new Response(null, { status: 409 });
      }
      folders.add(path);
      return Response.json({ metadata: { path_display: path } });
    }

    if (isDownload) {
      if (file?.payload === undefined) {
        return new Response(null, { status: 409 });
      }
      return new Response(file.payload, {
        status: 200,
        headers: { "dropbox-api-result": JSON.stringify({ rev: file.rev }) },
      });
    }

    if (isUpload) {
      const path = String(arg.path);
      const parent = path.slice(0, path.lastIndexOf("/"));
      if (parent !== "" && !folders.has(parent)) {
        return new Response(null, { status: 409 });
      }
      const mode = arg.mode;
      if (file !== undefined) {
        if (typeof mode === "object" && mode !== null) {
          const update = (mode as { update?: string }).update;
          if (update !== file.rev) {
            return new Response(null, { status: 409 });
          }
        }
      }
      counter += 1;
      file = {
        rev: `rev-${counter}`,
        payload: typeof init?.body === "string" ? init.body : "",
      };
      return Response.json({ rev: file.rev });
    }

    return new Response(null, { status: 405 });
  };

  return {
    fetch: fetchImpl as typeof fetch,
    requests,
    folders,
    file: () => file,
  };
}

function provider(fetchImpl: typeof fetch, options: { path?: string } = {}) {
  return createDropboxSyncProvider({
    accessToken: async () => "access-token",
    fetch: fetchImpl,
    ...options,
  });
}

describe("Dropbox object storage", () => {
  const OBJECT_DIR = "/truelingo/sync.enc.objects";

  function dropboxObjectServer() {
    const files = new Map<string, { rev: string; payload: string }>();
    let counter = 0;
    const folders = new Set<string>();
    const requests: Recorded[] = [];

    const seed = (name: string, payload: string) => {
      counter += 1;
      folders.add("/truelingo");
      folders.add(OBJECT_DIR);
      files.set(`${OBJECT_DIR}/${name}`, { rev: `rev-${counter}`, payload });
    };

    const fetchImpl = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = typeof input === "string" ? input : input.toString();
      const headers = new Headers(init?.headers);
      let arg: Record<string, unknown> = {};
      const rawArg = headers.get("dropbox-api-arg");
      if (rawArg !== null) {
        arg = JSON.parse(rawArg) as Record<string, unknown>;
      } else if (typeof init?.body === "string") {
        try {
          arg = JSON.parse(init.body) as Record<string, unknown>;
        } catch {
          arg = {};
        }
      }
      requests.push({
        url,
        method: init?.method ?? "GET",
        headers,
        arg,
        ...(typeof init?.body === "string" ? { body: init.body } : {}),
      });

      if (url.endsWith("/2/files/create_folder_v2")) {
        const path = String(arg.path);
        const parent = path.slice(0, path.lastIndexOf("/"));
        if (folders.has(path) || (parent !== "" && !folders.has(parent))) {
          return new Response(null, { status: 409 });
        }
        folders.add(path);
        return Response.json({ metadata: {} });
      }

      if (url.endsWith("/2/files/list_folder")) {
        if (!folders.has(OBJECT_DIR)) {
          return new Response(null, { status: 409 });
        }
        const entries = [...files.entries()].map(([path]) => ({
          ".tag": "file",
          name: path.split("/").at(-1),
          path_display: path,
        }));
        return Response.json({ entries, cursor: "", has_more: false });
      }

      if (url.endsWith("/2/files/download")) {
        const file = files.get(String(arg.path));
        if (file === undefined) {
          return new Response(null, { status: 409 });
        }
        return new Response(file.payload, {
          status: 200,
          headers: { "dropbox-api-result": JSON.stringify({ rev: file.rev }) },
        });
      }

      if (url.endsWith("/2/files/upload")) {
        const path = String(arg.path);
        const parent = path.slice(0, path.lastIndexOf("/"));
        if (parent !== "" && !folders.has(parent)) {
          return new Response(null, { status: 409 });
        }
        if (arg.mode === "add" && files.has(path)) {
          return new Response(null, { status: 409 });
        }
        counter += 1;
        const file = {
          rev: `rev-${counter}`,
          payload: typeof init?.body === "string" ? init.body : "",
        };
        files.set(path, file);
        return Response.json({ rev: file.rev });
      }

      if (url.endsWith("/2/files/delete_v2")) {
        const path = String(arg.path);
        if (!files.delete(path)) {
          return new Response(null, { status: 409 });
        }
        return Response.json({ metadata: {} });
      }

      return new Response(null, { status: 405 });
    };

    return {
      fetch: fetchImpl as typeof fetch,
      requests,
      seed,
      files,
      folders,
    };
  }

  function objectStore(fetchImpl: typeof fetch) {
    const store = provider(fetchImpl).objects;
    if (store === undefined) {
      throw new Error("Dropbox must expose object storage.");
    }
    return store;
  }

  it("lists keys from the object folder and reads ciphertext", async () => {
    const server = dropboxObjectServer();
    server.seed("segment_one", "first");
    server.seed("snapshot_two", "second");
    const store = objectStore(server.fetch);

    expect(await store.list()).toEqual(["segment_one", "snapshot_two"]);
    expect(await store.read("segment_one")).toEqual({
      revision: "rev-1",
      payload: "first",
    });
    expect(await store.read("segment_missing")).toBeUndefined();
    expect(server.requests[0]?.arg).toMatchObject({ path: OBJECT_DIR });
  });

  it("treats a missing object folder as empty", async () => {
    const server = dropboxObjectServer();

    expect(await objectStore(server.fetch).list()).toEqual([]);
    expect(server.requests[0]?.url).toContain("/2/files/list_folder");
  });

  it("writes with add mode after creating the object folder", async () => {
    const server = dropboxObjectServer();
    const store = objectStore(server.fetch);

    await expect(store.write("segment_new", "ciphertext")).resolves.toEqual({
      revision: "rev-1",
      payload: "ciphertext",
    });
    const folders = server.requests
      .filter((request) => request.url.endsWith("/2/files/create_folder_v2"))
      .map((request) => request.arg.path);
    expect(folders).toEqual(["/truelingo", OBJECT_DIR]);
    const upload = server.requests.find((request) =>
      request.url.endsWith("/2/files/upload"),
    );
    expect(upload?.arg).toMatchObject({
      path: `${OBJECT_DIR}/segment_new`,
      mode: "add",
      autorename: false,
    });

    await expect(store.write("segment_new", "again")).rejects.toThrow(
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
    const server = dropboxObjectServer();
    server.seed("segment_one", "first");
    const store = objectStore(server.fetch);

    await store.remove("segment_one");
    await store.remove("segment_missing");

    expect(server.files.size).toBe(0);
    expect(
      server.requests.filter((request) =>
        request.url.endsWith("/2/files/delete_v2"),
      ),
    ).toHaveLength(2);
  });
});

describe("Dropbox provider", () => {
  it("returns undefined when the file does not exist", async () => {
    const server = dropboxServer();
    await expect(provider(server.fetch).read()).resolves.toBeUndefined();

    expect(server.requests[0]?.arg).toMatchObject({
      path: "/truelingo/sync.enc",
    });
    expect(server.requests[0]?.headers.get("authorization")).toBe(
      "Bearer access-token",
    );
  });

  it("reads ciphertext with its Dropbox revision", async () => {
    const server = dropboxServer({ rev: "rev-1", payload: "ciphertext" });
    await expect(provider(server.fetch).read()).resolves.toEqual({
      revision: "rev-1",
      payload: "ciphertext",
    });
  });

  it("treats an empty remote file as absent", async () => {
    const server = dropboxServer({ rev: "rev-1", payload: "" });
    await expect(provider(server.fetch).read()).resolves.toBeUndefined();
  });

  it("writes a new file in overwrite mode after creating its folder", async () => {
    const server = dropboxServer();

    await expect(provider(server.fetch).write("ciphertext")).resolves.toEqual({
      revision: "rev-1",
      payload: "ciphertext",
    });

    expect(server.requests[0]?.url).toContain("/2/files/create_folder_v2");
    expect(server.requests[0]?.arg).toMatchObject({ path: "/truelingo" });
    const upload = server.requests.find((request) =>
      request.url.endsWith("/2/files/upload"),
    );
    expect(upload?.arg).toMatchObject({
      mode: "overwrite",
      autorename: false,
      mute: true,
    });
    expect(server.file()).toMatchObject({ payload: "ciphertext" });
  });

  it("creates every missing folder for a nested path", async () => {
    const server = dropboxServer();

    await provider(server.fetch, { path: "/a/b/sync.enc" }).write("payload");

    const folders = server.requests
      .filter((request) => request.url.endsWith("/2/files/create_folder_v2"))
      .map((request) => request.arg.path);
    expect(folders).toEqual(["/a", "/a/b"]);
    expect(server.requests.at(-1)?.url).toContain("/2/files/upload");
  });

  it("updates an existing file with the expected revision", async () => {
    const server = dropboxServer({ rev: "rev-1", payload: "old" });

    await expect(
      provider(server.fetch).write("new", { expectedRevision: "rev-1" }),
    ).resolves.toMatchObject({ payload: "new" });

    const upload = server.requests.find((request) =>
      request.url.endsWith("/2/files/upload"),
    );
    expect(upload?.arg.mode).toEqual({
      ".tag": "update",
      update: "rev-1",
    });
  });

  it("maps a stale revision to a conflict", async () => {
    const server = dropboxServer({ rev: "rev-2", payload: "remote" });

    await expect(
      provider(server.fetch).write("local", { expectedRevision: "rev-1" }),
    ).rejects.toThrow(SyncProviderConflictError);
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
    const server = dropboxServer();
    await expect(provider(server.fetch).write("")).rejects.toThrow(
      SyncProviderConfigurationError,
    );
  });

  it("requires a response revision", async () => {
    const fetchImpl = (async () => Response.json({})) as typeof fetch;
    await expect(provider(fetchImpl).read()).rejects.toThrow(SyncProviderError);
  });

  it("uses a configurable path", async () => {
    const server = dropboxServer();
    await provider(server.fetch, { path: "/custom/sync.enc" }).read();
    expect(server.requests[0]?.arg).toMatchObject({
      path: "/custom/sync.enc",
    });
  });

  it("rejects an invalid path", () => {
    expect(() =>
      createDropboxSyncProvider({
        accessToken: async () => "token",
        path: "relative",
      }),
    ).toThrow(SyncProviderConfigurationError);
  });
});
