import { describe, expect, it } from "vitest";
import {
  createAuthorizationRequest,
  createOAuthTokenManager,
  createPkceChallenge,
  exchangeAuthorizationCode,
  type OAuthProviderConfig,
  refreshOAuthTokens,
} from "../../src/sync/oauth";
import {
  SyncProviderAuthError,
  SyncProviderConfigurationError,
  SyncProviderNetworkError,
} from "../../src/sync/provider";

const config: OAuthProviderConfig = {
  authorizeUrl: "https://auth.example.test/authorize",
  tokenUrl: "https://auth.example.test/token",
  clientId: "client-id",
  redirectUri: "https://app.example.test/settings",
  scopes: ["scope-a", "scope-b"],
  authorizationParams: { access_type: "offline" },
};

const NOW = Date.parse("2026-01-01T00:00:00.000Z");

function fakeFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
): {
  fetch: typeof fetch;
  requests: Array<{ url: string; init?: RequestInit }>;
} {
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = typeof input === "string" ? input : input.toString();
    requests.push({ url, ...(init === undefined ? {} : { init }) });
    return handler(url, init);
  };
  return { fetch: fetchImpl as typeof fetch, requests };
}

describe("OAuth PKCE", () => {
  it("computes the RFC 7636 S256 challenge", async () => {
    await expect(
      createPkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    ).resolves.toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("builds an authorization URL with state and no client secret", async () => {
    const request = await createAuthorizationRequest(config, (length) =>
      new Uint8Array(length).fill(7),
    );
    const url = new URL(request.url);

    expect(url.origin + url.pathname).toBe(config.authorizeUrl);
    expect(url.searchParams.get("client_id")).toBe("client-id");
    expect(url.searchParams.get("redirect_uri")).toBe(config.redirectUri);
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toBe("scope-a scope-b");
    expect(url.searchParams.get("state")).toBe(request.state);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toBe(
      await createPkceChallenge(request.codeVerifier),
    );
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(request.url).not.toContain("client_secret");
  });

  it("omits the scope parameter when a provider configures its own", async () => {
    const request = await createAuthorizationRequest(
      { ...config, scopes: [] },
      (length) => new Uint8Array(length).fill(7),
    );

    expect(new URL(request.url).searchParams.has("scope")).toBe(false);
  });

  it("requires a client ID", async () => {
    await expect(
      createAuthorizationRequest({ ...config, clientId: "" }),
    ).rejects.toThrow(SyncProviderConfigurationError);
  });
});

describe("OAuth token exchange", () => {
  it("exchanges a code without a client secret", async () => {
    const { fetch, requests } = fakeFetch(
      () =>
        new Response(
          JSON.stringify({
            access_token: "access-1",
            refresh_token: "refresh-1",
            expires_in: 3600,
            token_type: "Bearer",
          }),
          { status: 200 },
        ),
    );

    const tokens = await exchangeAuthorizationCode(
      config,
      "code-1",
      "verifier-1",
      { fetch, now: () => NOW },
    );

    expect(tokens).toMatchObject({
      accessToken: "access-1",
      refreshToken: "refresh-1",
      expiresAt: NOW + 3_600_000,
      tokenType: "Bearer",
    });
    const body = new URLSearchParams(String(requests[0]?.init?.body ?? ""));
    expect(body.get("client_id")).toBe("client-id");
    expect(body.get("code")).toBe("code-1");
    expect(body.get("code_verifier")).toBe("verifier-1");
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("redirect_uri")).toBe(config.redirectUri);
    expect(body.has("client_secret")).toBe(false);
  });

  it("maps a rejected code to an auth error", async () => {
    const { fetch } = fakeFetch(() => new Response("{}", { status: 400 }));
    await expect(
      exchangeAuthorizationCode(config, "bad", "verifier", { fetch }),
    ).rejects.toThrow(SyncProviderAuthError);
  });

  it("maps a transport failure to a network error", async () => {
    const fetchImpl = async (): Promise<Response> => {
      throw new TypeError("offline");
    };
    await expect(
      exchangeAuthorizationCode(config, "code", "verifier", {
        fetch: fetchImpl as typeof fetch,
      }),
    ).rejects.toThrow(SyncProviderNetworkError);
  });

  it("preserves the previous refresh token when the response omits it", async () => {
    const { fetch } = fakeFetch(
      () =>
        new Response(JSON.stringify({ access_token: "access-2" }), {
          status: 200,
        }),
    );

    const tokens = await refreshOAuthTokens(config, "refresh-1", {
      fetch,
      now: () => NOW,
    });

    expect(tokens).toMatchObject({
      accessToken: "access-2",
      refreshToken: "refresh-1",
    });
  });
});

describe("OAuth token manager", () => {
  it("returns a valid access token without refreshing", async () => {
    const { fetch, requests } = fakeFetch(
      () => new Response("{}", { status: 500 }),
    );
    const manager = createOAuthTokenManager(config, {
      fetch,
      now: () => NOW,
      initialTokens: {
        accessToken: "access-1",
        refreshToken: "refresh-1",
        expiresAt: NOW + 3_600_000,
      },
    });

    await expect(manager.getAccessToken()).resolves.toBe("access-1");
    expect(requests).toHaveLength(0);
  });

  it("refreshes shortly before expiry and reuses the refresh token", async () => {
    const { fetch, requests } = fakeFetch(
      () =>
        new Response(JSON.stringify({ access_token: "access-2" }), {
          status: 200,
        }),
    );
    const manager = createOAuthTokenManager(config, {
      fetch,
      now: () => NOW,
      initialTokens: {
        accessToken: "access-1",
        refreshToken: "refresh-1",
        expiresAt: NOW + 30_000,
      },
    });

    await expect(manager.getAccessToken()).resolves.toBe("access-2");
    const body = new URLSearchParams(String(requests[0]?.init?.body ?? ""));
    expect(body.get("grant_type")).toBe("refresh_token");
    expect(body.get("refresh_token")).toBe("refresh-1");
    expect(manager.getTokens()).toMatchObject({
      accessToken: "access-2",
      refreshToken: "refresh-1",
    });
  });

  it("clears the session when refresh is rejected", async () => {
    const { fetch } = fakeFetch(() => new Response("{}", { status: 401 }));
    const manager = createOAuthTokenManager(config, {
      fetch,
      now: () => NOW,
      initialTokens: {
        accessToken: "access-1",
        refreshToken: "refresh-1",
        expiresAt: NOW,
      },
    });

    await expect(manager.getAccessToken()).rejects.toThrow(
      SyncProviderAuthError,
    );
    expect(manager.isConnected()).toBe(false);
    await expect(manager.getAccessToken()).rejects.toThrow(/not connected/i);
  });

  it("keeps the session after a transient refresh failure", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      if (calls === 1) {
        throw new TypeError("offline");
      }
      return Response.json({ access_token: "access-2" });
    };
    const manager = createOAuthTokenManager(config, {
      fetch: fetchImpl,
      now: () => NOW,
      initialTokens: {
        accessToken: "access-1",
        refreshToken: "refresh-1",
        expiresAt: NOW,
      },
    });

    await expect(manager.getAccessToken()).rejects.toThrow(
      SyncProviderNetworkError,
    );
    expect(manager.isConnected()).toBe(true);
    expect(manager.getTokens()).toMatchObject({
      refreshToken: "refresh-1",
    });

    await expect(manager.getAccessToken()).resolves.toBe("access-2");
    expect(calls).toBe(2);
  });

  it("clears tokens on disconnect", () => {
    const manager = createOAuthTokenManager(config, {
      initialTokens: { accessToken: "access-1" },
    });
    expect(manager.isConnected()).toBe(true);
    manager.clear();
    expect(manager.isConnected()).toBe(false);
  });

  it("does not restore tokens when a refresh finishes after disconnect", async () => {
    let release!: (response: Response) => void;
    let began!: () => void;
    const started = new Promise<void>((resolve) => {
      began = resolve;
    });
    const response = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const fetchImpl = (async () => {
      began();
      return response;
    }) as typeof fetch;
    const manager = createOAuthTokenManager(config, {
      fetch: fetchImpl,
      now: () => NOW,
      initialTokens: {
        accessToken: "access-1",
        refreshToken: "refresh-1",
        expiresAt: NOW,
      },
    });

    const pending = manager.getAccessToken();
    await started;
    manager.clear();
    release(Response.json({ access_token: "access-2" }));

    await expect(pending).rejects.toThrow(SyncProviderAuthError);
    expect(manager.isConnected()).toBe(false);
    expect(manager.getTokens()).toBeUndefined();
    await expect(manager.getAccessToken()).rejects.toThrow(/not connected/i);
  });
});
