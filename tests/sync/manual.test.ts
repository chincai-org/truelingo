import { describe, expect, it } from "vitest";
import { createMemoryAdapter } from "../../src/storage/memory";
import { SYNC_STATE_ID } from "../../src/storage/sync";
import type { StudySetRecord } from "../../src/storage/types";
import { DEFAULT_STUDY_SETTINGS } from "../../src/study/types";
import { SyncCryptoError } from "../../src/sync/crypto";
import {
  synchronizeWithProvider,
  synchronizeWithWebDav,
} from "../../src/sync/manual";
import { createMemorySyncProvider } from "../../src/sync/memory-provider";

const URL = "https://dav.example.test/truelingo/sync.json";
const NOW = new Date("2026-01-01T00:00:00.000Z");

function studySet(
  id: string,
  overrides: Partial<StudySetRecord> = {},
): StudySetRecord {
  return {
    id,
    name: `Set ${id}`,
    collectionIds: ["collection-1"],
    settings: DEFAULT_STUDY_SETTINGS,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...overrides,
  };
}

interface WebDavServer {
  readonly fetch: typeof fetch;
  readonly requests: Array<{ method: string; url: string; body?: string }>;
  payload(): string | undefined;
}

function webDavServer(): WebDavServer {
  let document: string | undefined;
  let documentRevision = 0;
  let objectRevision = 0;
  let directory = false;
  const objects = new Map<
    string,
    { readonly payload: string; revision: number }
  >();
  const requests: Array<{ method: string; url: string; body?: string }> = [];

  const fetchImpl = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const target = new globalThis.URL(
      typeof input === "string" ? input : input.toString(),
      "https://dav.example.test/",
    );
    const method = init?.method ?? "GET";
    requests.push({
      method,
      url: target.toString(),
      ...(typeof init?.body === "string" ? { body: init.body } : {}),
    });
    const body = typeof init?.body === "string" ? init.body : "";
    const isObject = target.pathname.includes(".objects/");
    const key = isObject
      ? decodeURIComponent(target.pathname.split("/").at(-1) ?? "")
      : "";

    if (method === "PROPFIND") {
      if (!directory) {
        return new Response(null, { status: 404 });
      }
      const entries = [...objects.keys()]
        .map(
          (name) =>
            `<d:response><d:href>/${encodeURIComponent(name)}</d:href></d:response>`,
        )
        .join("");
      return new Response(
        `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${entries}</d:multistatus>`,
        { status: 207 },
      );
    }

    if (method === "MKCOL") {
      if (directory) {
        return new Response(null, { status: 405 });
      }
      directory = true;
      return new Response(null, { status: 201 });
    }

    if (isObject) {
      if (method === "GET") {
        const object = objects.get(key);
        return object === undefined
          ? new Response(null, { status: 404 })
          : new Response(object.payload, {
              status: 200,
              headers: { etag: `"obj-${object.revision}"` },
            });
      }
      if (method === "PUT") {
        objectRevision += 1;
        objects.set(key, { payload: body, revision: objectRevision });
        return new Response(null, {
          status: 201,
          headers: { etag: `"obj-${objectRevision}"` },
        });
      }
      if (method === "DELETE") {
        objects.delete(key);
        return new Response(null, { status: 204 });
      }
      return new Response(null, { status: 405 });
    }

    if (method === "GET") {
      return document === undefined
        ? new Response(null, { status: 404 })
        : new Response(document, {
            status: 200,
            headers: { etag: `"rev-${documentRevision}"` },
          });
    }

    if (method === "PUT") {
      document = body;
      documentRevision += 1;
      return new Response(null, {
        status: 201,
        headers: { etag: `"rev-${documentRevision}"` },
      });
    }

    return new Response(null, { status: 405 });
  };

  return {
    fetch: fetchImpl as typeof fetch,
    requests,
    payload: () => {
      const stored = [...objects.values()].map((object) => object.payload);
      return [document ?? "", ...stored].join("\n");
    },
  };
}

describe("manual provider synchronization", () => {
  it("encrypts a snapshot for an OAuth-style provider", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );

    const result = await synchronizeWithProvider(
      storage,
      provider,
      { passphrase: "secret" },
      { now: () => NOW, iterations: 1_000 },
    );

    expect(result.status).toBe("synced");
    expect(result.uploaded).toBe(1);
    expect((await provider.read())?.payload).not.toContain("Set set-1");
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      sync: { status: "synced" },
    });
  });

  it("requires a passphrase before contacting the provider", async () => {
    const storage = createMemoryAdapter();
    const provider = createMemorySyncProvider();

    await expect(
      synchronizeWithProvider(storage, provider, { passphrase: "" }),
    ).rejects.toThrow(/passphrase/i);
    await expect(provider.read()).resolves.toBeUndefined();
  });
});

describe("manual WebDAV synchronization", () => {
  it("uploads encrypted data and records the last successful sync", async () => {
    const storage = createMemoryAdapter();
    const server = webDavServer();
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );

    const result = await synchronizeWithWebDav(
      storage,
      { url: URL, username: "user", password: "pass", passphrase: "secret" },
      { fetch: server.fetch, now: () => NOW, iterations: 1_000 },
    );

    expect(result.status).toBe("synced");
    expect(result.uploaded).toBe(1);
    expect(server.payload()).toBeDefined();
    expect(server.payload()).not.toContain("Set set-1");
    expect(server.payload()).not.toContain("secret");
    expect(await storage.get("studySets", "set-1")).toMatchObject({
      sync: { status: "synced" },
    });
    expect(await storage.get("syncState", SYNC_STATE_ID)).toMatchObject({
      lastSyncedAt: NOW.toISOString(),
      lastRemoteRevision: '"obj-1"',
    });
  });

  it("is idempotent on a second run without local changes", async () => {
    const storage = createMemoryAdapter();
    const server = webDavServer();
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );
    const settings = { url: URL, passphrase: "secret" };
    const options = {
      fetch: server.fetch,
      now: () => NOW,
      iterations: 1_000,
    };

    await synchronizeWithWebDav(storage, settings, options);
    const second = await synchronizeWithWebDav(storage, settings, options);

    expect(second.uploaded).toBe(0);
    expect(
      server.requests.filter((request) => request.method === "PUT"),
    ).toHaveLength(1);
  });

  it("rejects a wrong passphrase without losing pending local data", async () => {
    const storage = createMemoryAdapter();
    const server = webDavServer();
    await storage.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );
    await synchronizeWithWebDav(
      storage,
      { url: URL, passphrase: "correct" },
      { fetch: server.fetch, now: () => NOW, iterations: 1_000 },
    );

    const other = createMemoryAdapter();
    await other.put(
      "studySets",
      studySet("set-1", { sync: { status: "pending", revision: 0 } }),
    );

    await expect(
      synchronizeWithWebDav(
        other,
        { url: URL, passphrase: "wrong" },
        { fetch: server.fetch, now: () => NOW, iterations: 1_000 },
      ),
    ).rejects.toThrow(SyncCryptoError);
    expect(await other.get("studySets", "set-1")).toMatchObject({
      sync: { status: "pending" },
    });
  });

  it("requires a passphrase", async () => {
    await expect(
      synchronizeWithWebDav(createMemoryAdapter(), {
        url: URL,
        passphrase: "",
      }),
    ).rejects.toThrow(/passphrase/i);
  });
});
