import { describe, expect, it } from "vitest";
import {
  createMemorySyncProvider,
  SyncProviderConflictError,
} from "../../src/sync/memory-provider";

const PAYLOAD = '{"encrypted":"payload"}';

describe("in-memory synchronization provider", () => {
  it("returns undefined before the first upload", async () => {
    const provider = createMemorySyncProvider();

    expect(await provider.read()).toBeUndefined();
  });

  it("stores an opaque payload with a revision and reads it back", async () => {
    const provider = createMemorySyncProvider();
    const written = await provider.write(PAYLOAD);

    expect(written.revision).not.toBe("");
    expect(written.payload).toBe(PAYLOAD);
    expect(await provider.read()).toEqual(written);
  });

  it("advances the revision on each accepted upload", async () => {
    const provider = createMemorySyncProvider();
    const first = await provider.write(PAYLOAD);
    const second = await provider.write(PAYLOAD);

    expect(second.revision).not.toBe(first.revision);
  });

  it("rejects an upload based on a stale revision", async () => {
    const provider = createMemorySyncProvider();
    const first = await provider.write(PAYLOAD);

    await expect(
      provider.write("stale", { expectedRevision: "stale-revision" }),
    ).rejects.toThrow(SyncProviderConflictError);

    expect(await provider.read()).toEqual(first);
  });

  it("accepts an upload based on the current revision", async () => {
    const provider = createMemorySyncProvider();
    const first = await provider.write(PAYLOAD);

    const second = await provider.write("new", {
      expectedRevision: first.revision,
    });

    expect(second.revision).not.toBe(first.revision);
    expect(second.payload).toBe("new");
  });
});
