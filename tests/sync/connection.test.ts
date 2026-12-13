import { describe, expect, it, vi } from "vitest";
import { createOAuthConnection } from "../../src/sync/connection";
import type { OAuthProviderConfig } from "../../src/sync/oauth";
import { SyncProviderAuthError } from "../../src/sync/provider";

const config: OAuthProviderConfig = {
  authorizeUrl: "https://auth.example.test/authorize",
  tokenUrl: "https://auth.example.test/token",
  clientId: "client-id",
  redirectUri: "https://app.example.test/settings",
  scopes: ["scope"],
};

const NOW = Date.parse("2026-01-01T00:00:00.000Z");

function tokenFetch(tokens: Record<string, unknown>) {
  const requests: RequestInit[] = [];
  const fetchImpl = async (
    _input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    requests.push(init ?? {});
    return Response.json(tokens);
  };
  return { fetch: fetchImpl as typeof fetch, requests };
}

function callback(state: string, extra: Record<string, string> = {}): string {
  const url = new URL(config.redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("code", "authorization-code");
  for (const [name, value] of Object.entries(extra)) {
    url.searchParams.set(name, value);
  }
  return url.toString();
}

describe("OAuth connection", () => {
  it("exchanges a callback code for in-memory tokens", async () => {
    const server = tokenFetch({
      access_token: "access-1",
      refresh_token: "refresh-1",
      expires_in: 3600,
    });
    const connection = createOAuthConnection(config, {
      fetch: server.fetch,
      now: () => NOW,
    });

    const request = await connection.begin();
    const tokens = await connection.complete(callback(request.state));

    expect(tokens).toMatchObject({
      accessToken: "access-1",
      refreshToken: "refresh-1",
      expiresAt: NOW + 3_600_000,
    });
    expect(connection.isConnected()).toBe(true);
    await expect(connection.getAccessToken()).resolves.toBe("access-1");
    const body = new URLSearchParams(String(server.requests[0]?.body ?? ""));
    expect(body.get("code_verifier")).toBe(request.codeVerifier);
    expect(body.get("code")).toBe("authorization-code");
  });

  it("rejects a mismatched state and drops the pending request", async () => {
    const server = tokenFetch({ access_token: "access-1" });
    const connection = createOAuthConnection(config, { fetch: server.fetch });
    const request = await connection.begin();

    await expect(
      connection.complete(callback("not-the-state")),
    ).rejects.toThrow(SyncProviderAuthError);
    expect(connection.isConnected()).toBe(false);
    // The verifier was discarded, so replaying the real callback also fails.
    await expect(connection.complete(callback(request.state))).rejects.toThrow(
      /invalid or expired/i,
    );
    expect(server.requests).toHaveLength(0);
  });

  it("rejects a callback without a code", async () => {
    const connection = createOAuthConnection(config, {
      fetch: tokenFetch({ access_token: "access-1" }).fetch,
    });
    const request = await connection.begin();
    const url = new URL(config.redirectUri);
    url.searchParams.set("state", request.state);

    await expect(connection.complete(url.toString())).rejects.toThrow(
      /missing a code/i,
    );
  });

  it("rejects provider error callbacks", async () => {
    const connection = createOAuthConnection(config, {
      fetch: tokenFetch({ access_token: "access-1" }).fetch,
    });
    const request = await connection.begin();

    await expect(
      connection.complete(callback(request.state, { error: "access_denied" })),
    ).rejects.toThrow(/rejected/i);
    expect(connection.isConnected()).toBe(false);
  });

  it("expires a stale pending authorization", async () => {
    let current = NOW;
    const connection = createOAuthConnection(config, {
      fetch: tokenFetch({ access_token: "access-1" }).fetch,
      now: () => current,
    });
    const request = await connection.begin();
    current += 11 * 60_000;

    await expect(connection.complete(callback(request.state))).rejects.toThrow(
      /expired/i,
    );
  });

  it("allows only one callback per authorization", async () => {
    const server = tokenFetch({ access_token: "access-1" });
    const connection = createOAuthConnection(config, { fetch: server.fetch });
    const request = await connection.begin();

    await connection.complete(callback(request.state));
    await expect(connection.complete(callback(request.state))).rejects.toThrow(
      /invalid or expired/i,
    );
    expect(server.requests).toHaveLength(1);
  });

  it("disconnects by forgetting tokens", async () => {
    const connection = createOAuthConnection(config, {
      initialTokens: { accessToken: "access-1" },
    });
    expect(connection.isConnected()).toBe(true);

    connection.disconnect();

    expect(connection.isConnected()).toBe(false);
    await expect(connection.getAccessToken()).rejects.toThrow(
      SyncProviderAuthError,
    );
  });

  it("never logs tokens while connecting", async () => {
    const spies = (["log", "info", "debug", "warn", "error"] as const).map(
      (method) => vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    try {
      const connection = createOAuthConnection(config, {
        fetch: tokenFetch({
          access_token: "super-secret-token",
          refresh_token: "super-secret-refresh",
        }).fetch,
      });
      const request = await connection.begin();
      await connection.complete(callback(request.state));

      const logged = spies.flatMap((spy) => spy.mock.calls.flat().join(" "));
      expect(logged.join(" ")).not.toContain("super-secret");
    } finally {
      for (const spy of spies) {
        spy.mockRestore();
      }
    }
  });
});
