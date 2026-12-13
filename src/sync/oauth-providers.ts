import {
  createOAuthConnection,
  type OAuthConnection,
  type OAuthConnectionOptions,
} from "./connection";
import { createDropboxSyncProvider } from "./dropbox-provider";
import { createGoogleDriveSyncProvider } from "./google-drive-provider";
import type { OAuthProviderConfig } from "./oauth";
import type { SyncProvider } from "./provider";

export interface OAuthSyncProvider {
  readonly connection: OAuthConnection;
  readonly provider: SyncProvider;
}

export interface DropboxOAuthOptions extends OAuthConnectionOptions {
  /** Dropbox path, beginning with a slash. */
  readonly path?: string;
}

export interface SyncProviderFromConnectionOptions {
  readonly fileName?: string;
  /** Dropbox path, beginning with a slash. */
  readonly path?: string;
  readonly fetch?: typeof fetch;
}

export type OAuthSyncProviderId = "google-drive" | "dropbox";

/**
 * Providers that complete Authorization Code + PKCE through a same-tab
 * redirect. Google is absent on purpose: Google's token endpoint rejects a
 * secret-less exchange for web clients, so Google Drive uses Google Identity
 * Services instead (see `google-identity.ts`).
 */
export type OAuthRedirectProviderId = "dropbox";

export const OAUTH_SYNC_PROVIDERS: readonly OAuthSyncProviderId[] = [
  "google-drive",
  "dropbox",
];

export function oauthProviderLabel(provider: OAuthSyncProviderId): string {
  return provider === "google-drive" ? "Google Drive" : "Dropbox";
}

/** Public Dropbox OAuth configuration. No client secret exists in a static app. */
export function dropboxOAuthConfig(
  clientId: string,
  redirectUri: string,
): OAuthProviderConfig {
  return {
    authorizeUrl: "https://www.dropbox.com/oauth2/authorize",
    tokenUrl: "https://api.dropboxapi.com/oauth2/token",
    clientId,
    redirectUri,
    // Dropbox scopes are configured on the app, not in the authorization URL.
    scopes: [],
    authorizationParams: { token_access_type: "offline" },
  };
}

/** Wraps an already-connected session without creating a second token store. */
export function createSyncProviderFromConnection(
  provider: OAuthSyncProviderId,
  connection: OAuthConnection,
  options: SyncProviderFromConnectionOptions = {},
): SyncProvider {
  const accessToken = () => connection.getAccessToken();
  if (provider === "google-drive") {
    return createGoogleDriveSyncProvider({
      accessToken,
      ...(options.fileName === undefined ? {} : { fileName: options.fileName }),
      ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
    });
  }
  return createDropboxSyncProvider({
    accessToken,
    ...(options.path === undefined ? {} : { path: options.path }),
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
  });
}

/** Dropbox adapter composed with its OAuth PKCE session. */
export function createDropboxOAuthProvider(
  config: OAuthProviderConfig,
  options: DropboxOAuthOptions = {},
): OAuthSyncProvider {
  const connection = createOAuthConnection(config, options);
  return {
    connection,
    provider: createDropboxSyncProvider({
      accessToken: () => connection.getAccessToken(),
      ...(options.path === undefined ? {} : { path: options.path }),
      ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
    }),
  };
}
