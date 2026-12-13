import {
  createAuthorizationRequest,
  createOAuthTokenManager,
  exchangeAuthorizationCode,
  type OAuthAuthorizationRequest,
  type OAuthProviderConfig,
  type OAuthTokenManager,
  type OAuthTokens,
} from "./oauth";
import { SyncProviderAuthError } from "./provider";

const PENDING_AUTHORIZATION_MS = 10 * 60_000;

export interface OAuthConnectionOptions {
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
  /** Optional tokens restored by the caller. Never persisted by this module. */
  readonly initialTokens?: OAuthTokens;
}

/**
 * Provider-independent OAuth session. Tokens live in memory only: a static
 * application has no safe persistent secret store, so a reload requires a new
 * authorization. `disconnect()` forgets the tokens and the pending request.
 */
export interface OAuthConnection {
  /** Build the authorization URL and remember the PKCE verifier and state. */
  begin(): Promise<OAuthAuthorizationRequest>;
  /** Validate the callback and exchange its code for tokens. */
  complete(callbackUrl: string): Promise<OAuthTokens>;
  disconnect(): void;
  isConnected(): boolean;
  getAccessToken(): Promise<string>;
  getTokens(): OAuthTokens | undefined;
}

interface PendingAuthorization {
  readonly state: string;
  readonly verifier: string;
  readonly createdAt: number;
}

function parseCallback(callbackUrl: string): URL {
  let url: URL;
  try {
    url = new URL(callbackUrl);
  } catch {
    throw new SyncProviderAuthError(
      "The authorization callback URL is invalid.",
    );
  }
  return url;
}

export function createOAuthConnection(
  config: OAuthProviderConfig,
  options: OAuthConnectionOptions = {},
): OAuthConnection {
  const now = options.now ?? Date.now;
  const tokens: OAuthTokenManager = createOAuthTokenManager(config, {
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
    now,
    ...(options.initialTokens === undefined
      ? {}
      : { initialTokens: options.initialTokens }),
  });
  let pending: PendingAuthorization | undefined;

  return {
    async begin() {
      const request = await createAuthorizationRequest(config);
      pending = {
        state: request.state,
        verifier: request.codeVerifier,
        createdAt: now(),
      };
      return request;
    },

    async complete(callbackUrl) {
      const url = parseCallback(callbackUrl);
      const state = url.searchParams.get("state");
      const current = pending;
      // A missing, expired, reused, or mismatched state is a CSRF failure. The
      // verifier is dropped so the callback cannot be replayed.
      if (
        current === undefined ||
        state === null ||
        state !== current.state ||
        now() - current.createdAt > PENDING_AUTHORIZATION_MS
      ) {
        pending = undefined;
        throw new SyncProviderAuthError(
          "The authorization response is invalid or expired. Start again.",
        );
      }

      const failed = url.searchParams.get("error");
      if (failed !== null) {
        pending = undefined;
        throw new SyncProviderAuthError(
          "The provider rejected the authorization request.",
        );
      }

      const code = url.searchParams.get("code");
      if (code === null || code.length === 0) {
        pending = undefined;
        throw new SyncProviderAuthError(
          "The authorization response was missing a code.",
        );
      }

      pending = undefined;
      const exchanged = await exchangeAuthorizationCode(
        config,
        code,
        current.verifier,
        {
          ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
          now,
        },
      );
      tokens.setTokens(exchanged);
      return exchanged;
    },

    disconnect() {
      pending = undefined;
      tokens.clear();
    },

    isConnected() {
      return tokens.isConnected();
    },

    getAccessToken() {
      return tokens.getAccessToken();
    },

    getTokens() {
      return tokens.getTokens();
    },
  };
}
