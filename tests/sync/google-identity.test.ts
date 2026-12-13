import { describe, expect, it } from "vitest";
import {
  createGoogleTokenSession,
  type GoogleAccounts,
} from "../../src/sync/google-identity";
import {
  SyncProviderAuthError,
  SyncProviderConfigurationError,
} from "../../src/sync/provider";

const NOW = Date.parse("2026-01-01T00:00:00.000Z");

interface TokenConfig {
  readonly client_id: string;
  readonly scope: string;
  readonly callback: (response: {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  }) => void;
  readonly error_callback?: (error: {
    type?: string;
    message?: string;
  }) => void;
}

function fakeGoogle(
  response: Parameters<TokenConfig["callback"]>[0],
  capture?: (config: TokenConfig) => void,
): GoogleAccounts {
  return {
    accounts: {
      oauth2: {
        initTokenClient: (config) => {
          capture?.(config as TokenConfig);
          return {
            requestAccessToken: () => {
              config.callback(response);
            },
          };
        },
      },
    },
  };
}

describe("Google Identity Services session", () => {
  it("requests the Drive app-data scope and keeps the token in memory", async () => {
    let config: TokenConfig | undefined;
    const google = fakeGoogle(
      { access_token: "drive-token", expires_in: 3600 },
      (value) => {
        config = value;
      },
    );
    const session = createGoogleTokenSession({
      clientId: "public-client",
      google,
      now: () => NOW,
    });

    await session.connect();

    expect(config?.client_id).toBe("public-client");
    expect(config?.scope).toBe("https://www.googleapis.com/auth/drive.appdata");
    await expect(session.accessToken()).resolves.toBe("drive-token");
    expect(session.isConnected()).toBe(true);

    session.disconnect();
    expect(session.isConnected()).toBe(false);
    await expect(session.accessToken()).rejects.toThrow(SyncProviderAuthError);
  });

  it("rejects an empty client ID before opening a popup", () => {
    expect(() =>
      createGoogleTokenSession({
        clientId: " ",
        google: fakeGoogle({ access_token: "token" }),
      }),
    ).toThrow(SyncProviderConfigurationError);
  });

  it("maps a consent error to an authentication error", async () => {
    const session = createGoogleTokenSession({
      clientId: "public-client",
      google: fakeGoogle({ error: "access_denied" }),
    });

    await expect(session.connect()).rejects.toThrow(SyncProviderAuthError);
    expect(session.isConnected()).toBe(false);
  });

  it("expires the token instead of returning a stale access token", async () => {
    let now = NOW;
    const session = createGoogleTokenSession({
      clientId: "public-client",
      google: fakeGoogle({ access_token: "token", expires_in: 60 }),
      now: () => now,
    });
    await session.connect();

    now += 61_000;

    expect(session.isConnected()).toBe(false);
    await expect(session.accessToken()).rejects.toThrow(SyncProviderAuthError);
  });
});
