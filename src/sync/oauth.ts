import { encodeBase64 } from "./base64";
import {
  SyncProviderAuthError,
  SyncProviderConfigurationError,
  SyncProviderNetworkError,
} from "./provider";

const REFRESH_SKEW_MS = 60_000;
const VERIFIER_BYTES = 48;
const STATE_BYTES = 24;

export interface OAuthProviderConfig {
  readonly authorizeUrl: string;
  readonly tokenUrl: string;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly scopes: readonly string[];
  /** Extra provider-specific authorization parameters, never secrets. */
  readonly authorizationParams?: Readonly<Record<string, string>>;
}

export interface OAuthTokens {
  readonly accessToken: string;
  readonly refreshToken?: string;
  /** Epoch milliseconds, when the provider reports `expires_in`. */
  readonly expiresAt?: number;
  readonly tokenType?: string;
  readonly scope?: string;
}

export interface OAuthAuthorizationRequest {
  readonly url: string;
  readonly state: string;
  readonly codeVerifier: string;
}

export interface OAuthTokenRequestOptions {
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
}

export interface OAuthTokenManagerOptions extends OAuthTokenRequestOptions {
  readonly initialTokens?: OAuthTokens;
}

export interface OAuthTokenManager {
  getAccessToken(): Promise<string>;
  getTokens(): OAuthTokens | undefined;
  setTokens(tokens: OAuthTokens): void;
  clear(): void;
  isConnected(): boolean;
}

type Bytes = Uint8Array<ArrayBuffer>;

function webCrypto(): Crypto {
  const value = globalThis.crypto;
  if (value === undefined || value.subtle === undefined) {
    throw new SyncProviderConfigurationError(
      "Web Crypto is required for OAuth PKCE.",
    );
  }
  return value;
}

function base64Url(bytes: Bytes): string {
  return encodeBase64(bytes)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function randomBytes(length: number): Bytes {
  const bytes = new Uint8Array(length);
  webCrypto().getRandomValues(bytes);
  return bytes;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function requiredString(
  record: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = record[field];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function parseTokenResponse(
  value: unknown,
  previousRefreshToken: string | undefined,
  now: number,
): OAuthTokens {
  const record = asRecord(value);
  const accessToken =
    record === undefined ? undefined : requiredString(record, "access_token");
  if (record === undefined || accessToken === undefined) {
    throw new SyncProviderAuthError(
      "The authorization server returned no access token.",
    );
  }

  const expiresIn = record.expires_in;
  const refreshToken =
    requiredString(record, "refresh_token") ?? previousRefreshToken;
  return {
    accessToken,
    ...(refreshToken === undefined ? {} : { refreshToken }),
    ...(typeof expiresIn === "number" && Number.isFinite(expiresIn)
      ? { expiresAt: now + Math.max(0, expiresIn) * 1000 }
      : {}),
    ...(requiredString(record, "token_type") === undefined
      ? {}
      : { tokenType: requiredString(record, "token_type") }),
    ...(requiredString(record, "scope") === undefined
      ? {}
      : { scope: requiredString(record, "scope") }),
  };
}

async function tokenRequest(
  config: OAuthProviderConfig,
  body: URLSearchParams,
  options: OAuthTokenRequestOptions,
  previousRefreshToken?: string,
): Promise<OAuthTokens> {
  const doFetch: typeof fetch =
    options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  let response: Response;
  try {
    response = await doFetch(config.tokenUrl, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json",
      },
      body,
      cache: "no-store",
    });
  } catch {
    throw new SyncProviderNetworkError(
      "The authorization server could not be reached.",
    );
  }

  if (response.status === 400 || response.status === 401) {
    throw new SyncProviderAuthError(
      "The authorization code or refresh token was rejected.",
      response.status,
    );
  }
  if (!response.ok) {
    throw new SyncProviderAuthError(
      `The authorization server rejected the token request with status ${response.status}.`,
      response.status,
    );
  }

  let value: unknown;
  try {
    value = await response.json();
  } catch {
    throw new SyncProviderAuthError(
      "The authorization server returned an invalid token response.",
    );
  }
  return parseTokenResponse(
    value,
    previousRefreshToken,
    (options.now ?? Date.now)(),
  );
}

/** RFC 7636 S256 challenge for a code verifier. */
export async function createPkceChallenge(verifier: string): Promise<string> {
  const digest = await webCrypto().subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return base64Url(new Uint8Array(digest));
}

export function createPkcePair(
  random: (length: number) => Bytes = randomBytes,
): {
  readonly verifier: string;
  readonly challenge: Promise<string>;
} {
  const verifier = base64Url(random(VERIFIER_BYTES));
  return { verifier, challenge: createPkceChallenge(verifier) };
}

export async function createAuthorizationRequest(
  config: OAuthProviderConfig,
  random: (length: number) => Bytes = randomBytes,
): Promise<OAuthAuthorizationRequest> {
  if (config.clientId.trim().length === 0) {
    throw new SyncProviderConfigurationError("An OAuth client ID is required.");
  }
  if (!URL.canParse(config.authorizeUrl) || !URL.canParse(config.redirectUri)) {
    throw new SyncProviderConfigurationError(
      "The OAuth authorization URL or redirect URI is invalid.",
    );
  }

  const { verifier, challenge } = createPkcePair(random);
  const state = base64Url(random(STATE_BYTES));
  const url = new URL(config.authorizeUrl);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  if (config.scopes.length > 0) {
    url.searchParams.set("scope", config.scopes.join(" "));
  }
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", await challenge);
  url.searchParams.set("code_challenge_method", "S256");
  for (const [name, value] of Object.entries(
    config.authorizationParams ?? {},
  )) {
    url.searchParams.set(name, value);
  }

  return { url: url.toString(), state, codeVerifier: verifier };
}

export async function exchangeAuthorizationCode(
  config: OAuthProviderConfig,
  code: string,
  codeVerifier: string,
  options: OAuthTokenRequestOptions = {},
): Promise<OAuthTokens> {
  const body = new URLSearchParams({
    client_id: config.clientId,
    code,
    code_verifier: codeVerifier,
    grant_type: "authorization_code",
    redirect_uri: config.redirectUri,
  });
  return tokenRequest(config, body, options);
}

export async function refreshOAuthTokens(
  config: OAuthProviderConfig,
  refreshToken: string,
  options: OAuthTokenRequestOptions = {},
): Promise<OAuthTokens> {
  const body = new URLSearchParams({
    client_id: config.clientId,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  return tokenRequest(config, body, options, refreshToken);
}

/**
 * In-memory tokens are the most restricted storage this static app can offer.
 * Refreshing is lazy: a token is refreshed shortly before it expires, and a
 * rejected refresh token clears the session instead of retrying forever.
 */
export function createOAuthTokenManager(
  config: OAuthProviderConfig,
  options: OAuthTokenManagerOptions = {},
): OAuthTokenManager {
  const now = options.now ?? Date.now;
  let tokens = options.initialTokens;
  let refreshing: Promise<OAuthTokens> | undefined;
  // Disconnect and explicit token replacement must win over a refresh that was
  // already in flight. Without a generation check, a refresh that resolves
  // after the user disconnected would silently sign the provider back in.
  let generation = 0;

  async function refresh(): Promise<OAuthTokens> {
    if (tokens?.refreshToken === undefined) {
      throw new SyncProviderAuthError(
        "Authorization expired. Reconnect the provider.",
      );
    }
    const startedAt = generation;
    try {
      const next = await refreshOAuthTokens(config, tokens.refreshToken, {
        ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
        now,
      });
      if (generation !== startedAt) {
        throw new SyncProviderAuthError(
          "The provider was disconnected while authorization was refreshing.",
        );
      }
      tokens = next;
      return next;
    } catch (error) {
      // A revoked or rejected refresh token ends the session. A transient
      // network failure must not, or the user would have to reconnect for a
      // temporary outage while the refresh token is still valid.
      if (error instanceof SyncProviderAuthError && generation === startedAt) {
        tokens = undefined;
      }
      throw error;
    }
  }

  return {
    async getAccessToken() {
      if (tokens === undefined) {
        throw new SyncProviderAuthError(
          "This provider is not connected. Connect it first.",
        );
      }
      if (
        tokens.expiresAt !== undefined &&
        tokens.expiresAt - now() <= REFRESH_SKEW_MS
      ) {
        refreshing ??= refresh().finally(() => {
          refreshing = undefined;
        });
        return (await refreshing).accessToken;
      }
      return tokens.accessToken;
    },
    getTokens() {
      return tokens;
    },
    setTokens(next) {
      generation += 1;
      tokens = next;
    },
    clear() {
      generation += 1;
      tokens = undefined;
      refreshing = undefined;
    },
    isConnected() {
      return tokens !== undefined;
    },
  };
}
