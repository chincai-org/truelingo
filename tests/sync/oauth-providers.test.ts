import { describe, expect, it } from "vitest";
import { createOAuthConnection } from "../../src/sync/connection";
import type { OAuthProviderConfig } from "../../src/sync/oauth";
import {
  createDropboxOAuthProvider,
  createSyncProviderFromConnection,
  dropboxOAuthConfig,
  oauthProviderLabel,
} from "../../src/sync/oauth-providers";

const config: OAuthProviderConfig = {
  authorizeUrl: "https://auth.example.test/authorize",
  tokenUrl: "https://auth.example.test/token",
  clientId: "client-id",
  redirectUri: "https://app.example.test/settings",
  scopes: ["scope"],
};

function callback(state: string): string {
  const url = new URL(config.redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("code", "code-1");
  return url.toString();
}

describe("OAuth provider composition", () => {
  it("connects Dropbox and sends the exchanged token", async () => {
    const requests: Array<{ url: URL; headers: Headers }> = [];
    const fetchImpl = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = new URL(typeof input === "string" ? input : input.toString());
      requests.push({ url, headers: new Headers(init?.headers) });
      if (url.hostname === "auth.example.test") {
        return Response.json({ access_token: "dropbox-token" });
      }
      return new Response(null, { status: 409 });
    };

    const { connection, provider } = createDropboxOAuthProvider(config, {
      fetch: fetchImpl as typeof fetch,
      path: "/custom/sync.enc",
    });
    const request = await connection.begin();
    await connection.complete(callback(request.state));

    await expect(provider.read()).resolves.toBeUndefined();

    const download = requests.find(
      (entry) => entry.url.hostname !== "auth.example.test",
    );
    expect(download?.headers.get("authorization")).toBe("Bearer dropbox-token");
    expect(download?.headers.get("dropbox-api-arg")).toContain(
      "/custom/sync.enc",
    );
  });

  it("builds Dropbox configuration without an authorization scope", () => {
    const dropbox = dropboxOAuthConfig(
      "client-id",
      "https://app.example.test/",
    );

    expect(dropbox.authorizeUrl).toBe(
      "https://www.dropbox.com/oauth2/authorize",
    );
    expect(dropbox.tokenUrl).toBe("https://api.dropboxapi.com/oauth2/token");
    expect(dropbox.scopes).toEqual([]);
    expect(dropbox.authorizationParams).toEqual({
      token_access_type: "offline",
    });
    expect(oauthProviderLabel("dropbox")).toBe("Dropbox");
  });

  it("wraps an existing OAuth connection without a second token store", async () => {
    const requests: Array<{ url: URL; authorization: string | null }> = [];
    const fetchImpl = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = new URL(typeof input === "string" ? input : input.toString());
      requests.push({
        url,
        authorization: new Headers(init?.headers).get("authorization"),
      });
      return new Response(null, { status: 409 });
    };
    const connection = createOAuthConnection(
      dropboxOAuthConfig("client-id", "https://app.example.test/"),
      { initialTokens: { accessToken: "restored-token" } },
    );

    const provider = createSyncProviderFromConnection("dropbox", connection, {
      fetch: fetchImpl as typeof fetch,
      path: "/sync.enc",
    });
    await provider.read();

    expect(requests[0]?.authorization).toBe("Bearer restored-token");
  });
});
