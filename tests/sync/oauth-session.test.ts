import { describe, expect, it } from "vitest";
import {
  completeOAuthRedirect,
  consumeOAuthCallbackMessage,
  disconnectOAuthProvider,
  getOAuthSession,
  type OAuthSessionStorage,
  startOAuthAuthorization,
} from "../../src/sync/oauth-session";

const NOW = Date.parse("2026-01-01T00:00:00.000Z");
const REDIRECT = "https://app.example.test/";
const CLIENT_ID = "public-client-id";

function memorySession(): OAuthSessionStorage & {
  readonly values: Map<string, string>;
} {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

function tokenFetch(accessToken = "access-1") {
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    requests.push({
      url: typeof input === "string" ? input : input.toString(),
      ...(init === undefined ? {} : { init }),
    });
    return Response.json({ access_token: accessToken, expires_in: 3600 });
  };
  return { fetch: fetchImpl as typeof fetch, requests };
}

describe("OAuth provider session", () => {
  it("stores a single pending authorization and returns the provider URL", async () => {
    const storage = memorySession();

    const url = await startOAuthAuthorization("dropbox", CLIENT_ID, REDIRECT, {
      storage,
      now: () => NOW,
    });

    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe(
      "https://www.dropbox.com/oauth2/authorize",
    );
    expect(parsed.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(parsed.searchParams.get("redirect_uri")).toBe(REDIRECT);
    expect(parsed.searchParams.get("code_challenge_method")).toBe("S256");
    expect(parsed.searchParams.get("token_access_type")).toBe("offline");
    expect(parsed.searchParams.has("scope")).toBe(false);
    expect(storage.values.size).toBe(1);
  });

  it("exchanges the callback code and keeps the session in memory", async () => {
    const storage = memorySession();
    const { fetch, requests } = tokenFetch("dropbox-token");
    const url = new URL(
      await startOAuthAuthorization("dropbox", CLIENT_ID, REDIRECT, {
        storage,
        now: () => NOW,
      }),
    );
    const state = url.searchParams.get("state") ?? "";
    const callback = `${REDIRECT}?code=code-1&state=${encodeURIComponent(state)}`;

    const result = await completeOAuthRedirect(callback, {
      storage,
      fetch,
      now: () => NOW,
    });

    expect(result).toEqual({
      url: "https://app.example.test/#/settings",
      provider: "dropbox",
    });
    expect(storage.values.size).toBe(0);
    expect(requests[0]?.init?.method).toBe("POST");
    expect(requests[0]?.init?.body?.toString()).toContain("code=code-1");
    expect(getOAuthSession("dropbox")?.connection?.isConnected()).toBe(true);
    disconnectOAuthProvider("dropbox");
    expect(getOAuthSession("dropbox")).toBeUndefined();
  });

  it("rejects a callback whose state does not match", async () => {
    const storage = memorySession();
    const { fetch } = tokenFetch();
    await startOAuthAuthorization("dropbox", CLIENT_ID, REDIRECT, {
      storage,
      now: () => NOW,
    });

    const result = await completeOAuthRedirect(
      `${REDIRECT}?code=code-1&state=wrong`,
      { storage, fetch, now: () => NOW },
    );

    expect(result?.error).toMatch(/invalid or expired/i);
    expect(result?.provider).toBeUndefined();
    expect(storage.values.size).toBe(0);
    expect(getOAuthSession("dropbox")).toBeUndefined();
    expect(consumeOAuthCallbackMessage()).toMatch(/invalid or expired/i);
    expect(consumeOAuthCallbackMessage()).toBeUndefined();
  });

  it("rejects an expired authorization request", async () => {
    const storage = memorySession();
    const url = new URL(
      await startOAuthAuthorization("dropbox", CLIENT_ID, REDIRECT, {
        storage,
        now: () => NOW,
      }),
    );
    const state = url.searchParams.get("state") ?? "";

    const result = await completeOAuthRedirect(
      `${REDIRECT}?code=code-1&state=${encodeURIComponent(state)}`,
      { storage, now: () => NOW + 11 * 60_000 },
    );

    expect(result?.error).toMatch(/invalid or expired/i);
    expect(getOAuthSession("dropbox")).toBeUndefined();
  });

  it("requires an authorization started in this tab", async () => {
    const storage = memorySession();

    const result = await completeOAuthRedirect(
      `${REDIRECT}?code=code-1&state=state-1`,
      { storage, now: () => NOW },
    );

    expect(result?.error).toMatch(/not started/i);
    expect(result?.url).toBe("https://app.example.test/#/settings");
  });

  it("ignores a normal page load and reports a rejected consent", async () => {
    const storage = memorySession();
    expect(
      await completeOAuthRedirect(REDIRECT, { storage, now: () => NOW }),
    ).toBeUndefined();

    const url = new URL(
      await startOAuthAuthorization("dropbox", CLIENT_ID, REDIRECT, {
        storage,
        now: () => NOW,
      }),
    );
    const state = url.searchParams.get("state") ?? "";
    const denied = await completeOAuthRedirect(
      `${REDIRECT}?error=access_denied&state=${encodeURIComponent(state)}`,
      { storage, now: () => NOW },
    );

    expect(denied?.error).toMatch(/rejected|cancelled/i);
    expect(storage.values.size).toBe(0);
  });
});
