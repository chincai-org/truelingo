import { createOAuthConnection, type OAuthConnection } from "./connection";
import { createAuthorizationRequest, exchangeAuthorizationCode } from "./oauth";
import {
  createSyncProviderFromConnection,
  dropboxOAuthConfig,
  type OAuthRedirectProviderId,
  type OAuthSyncProviderId,
} from "./oauth-providers";
import { type SyncProvider, SyncProviderConfigurationError } from "./provider";

const PENDING_KEY = "truelingo-oauth-pending";
const PENDING_TTL_MS = 10 * 60_000;

/** The subset of `Storage` needed to survive a same-tab OAuth redirect. */
export interface OAuthSessionStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface OAuthSession {
  readonly provider: OAuthSyncProviderId;
  /** Present for providers connected through the PKCE redirect flow. */
  readonly connection?: OAuthConnection;
  readonly sync: SyncProvider;
  /** Extra cleanup for sessions that do not use an OAuthConnection. */
  readonly disconnect?: () => void;
}

export interface StartOAuthOptions {
  readonly storage?: OAuthSessionStorage;
  readonly now?: () => number;
  /** Test seam for deterministic PKCE material. */
  readonly random?: (length: number) => Uint8Array<ArrayBuffer>;
}

export interface CompleteOAuthOptions {
  readonly storage?: OAuthSessionStorage;
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
}

export interface CompletedOAuthRedirect {
  /** Callback URL without the authorization parameters. */
  readonly url: string;
  readonly provider?: OAuthRedirectProviderId;
  readonly error?: string;
}

interface PendingAuthorization {
  readonly provider: OAuthRedirectProviderId;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly state: string;
  readonly codeVerifier: string;
  readonly createdAt: number;
}

const sessions = new Map<OAuthSyncProviderId, OAuthSession>();
let callbackMessage: string | undefined;

function sessionStorage(): OAuthSessionStorage | undefined {
  try {
    const storage = globalThis.sessionStorage;
    const probe = "__truelingo_probe__";
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return storage;
  } catch {
    return undefined;
  }
}

function isProvider(value: unknown): value is OAuthRedirectProviderId {
  return value === "dropbox";
}

function parsePending(value: string | null): PendingAuthorization | undefined {
  if (value === null) {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return undefined;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return undefined;
  }
  const record = parsed as Record<string, unknown>;
  if (
    !isProvider(record.provider) ||
    typeof record.clientId !== "string" ||
    typeof record.redirectUri !== "string" ||
    typeof record.state !== "string" ||
    typeof record.codeVerifier !== "string" ||
    typeof record.createdAt !== "number"
  ) {
    return undefined;
  }
  return {
    provider: record.provider,
    clientId: record.clientId,
    redirectUri: record.redirectUri,
    state: record.state,
    codeVerifier: record.codeVerifier,
    createdAt: record.createdAt,
  };
}

function cleanCallbackUrl(callbackUrl: string): string {
  const url = new URL(callbackUrl);
  return `${url.origin}${url.pathname}#/settings`;
}

function fail(url: string, message: string): CompletedOAuthRedirect {
  callbackMessage = message;
  return { url, error: message };
}

function describeFailure(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "The provider authorization failed.";
}

/**
 * Starts Authorization Code + PKCE. Only the short-lived verifier and state
 * survive the redirect, in session storage; tokens and passphrases never do.
 */
export async function startOAuthAuthorization(
  provider: OAuthRedirectProviderId,
  clientId: string,
  redirectUri: string,
  options: StartOAuthOptions = {},
): Promise<string> {
  if (clientId.trim().length === 0) {
    throw new SyncProviderConfigurationError("An OAuth client ID is required.");
  }
  const storage = options.storage ?? sessionStorage();
  if (storage === undefined) {
    throw new SyncProviderConfigurationError(
      "This browser cannot keep the authorization request across a redirect. Open TrueLingo over HTTP or HTTPS and try again.",
    );
  }
  const config = dropboxOAuthConfig(clientId, redirectUri);
  const request = await createAuthorizationRequest(config, options.random);
  const pending: PendingAuthorization = {
    provider,
    clientId,
    redirectUri,
    state: request.state,
    codeVerifier: request.codeVerifier,
    createdAt: (options.now ?? Date.now)(),
  };
  storage.setItem(PENDING_KEY, JSON.stringify(pending));
  return request.url;
}

/**
 * Completes a redirect callback when one is present. A normal page load
 * returns `undefined`; a failed exchange still returns a clean URL so the
 * application can boot and show the message.
 */
export async function completeOAuthRedirect(
  callbackUrl: string,
  options: CompleteOAuthOptions = {},
): Promise<CompletedOAuthRedirect | undefined> {
  let url: URL;
  try {
    url = new URL(callbackUrl);
  } catch {
    return undefined;
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const denied = url.searchParams.get("error");
  if (code === null && state === null && denied === null) {
    return undefined;
  }

  const clean = cleanCallbackUrl(callbackUrl);
  const storage = options.storage ?? sessionStorage();
  const now = options.now ?? Date.now;
  const pending = parsePending(storage?.getItem(PENDING_KEY) ?? null);
  storage?.removeItem(PENDING_KEY);

  if (denied !== null) {
    return fail(clean, "Provider authorization was cancelled.");
  }
  if (pending === undefined) {
    return fail(
      clean,
      "The authorization response was not started in this tab. Connect the provider again.",
    );
  }
  if (
    state === null ||
    state !== pending.state ||
    now() - pending.createdAt > PENDING_TTL_MS
  ) {
    return fail(
      clean,
      "The authorization response is invalid or expired. Connect the provider again.",
    );
  }
  if (code === null || code.length === 0) {
    return fail(clean, "The authorization response was missing a code.");
  }

  try {
    const config = dropboxOAuthConfig(pending.clientId, pending.redirectUri);
    const tokens = await exchangeAuthorizationCode(
      config,
      code,
      pending.codeVerifier,
      {
        ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
        now,
      },
    );
    const connection = createOAuthConnection(config, {
      initialTokens: tokens,
      ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
      now,
    });
    sessions.set(pending.provider, {
      provider: pending.provider,
      connection,
      sync: createSyncProviderFromConnection(pending.provider, connection, {
        ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
      }),
    });
    callbackMessage = undefined;
    return { url: clean, provider: pending.provider };
  } catch (error) {
    return fail(clean, describeFailure(error));
  }
}

export function getOAuthSession(
  provider: OAuthSyncProviderId,
): OAuthSession | undefined {
  return sessions.get(provider);
}

/** Registers a connected session built outside the redirect flow. */
export function setOAuthSession(session: OAuthSession): void {
  sessions.set(session.provider, session);
}

export function disconnectOAuthProvider(provider: OAuthSyncProviderId): void {
  const session = sessions.get(provider);
  session?.connection?.disconnect();
  session?.disconnect?.();
  sessions.delete(provider);
}

/** Returns the last redirect failure once, so the settings panel can show it. */
export function consumeOAuthCallbackMessage(): string | undefined {
  const message = callbackMessage;
  callbackMessage = undefined;
  return message;
}
