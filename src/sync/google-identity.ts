import {
  SyncProviderAuthError,
  SyncProviderConfigurationError,
} from "./provider";

const GOOGLE_IDENTITY_SCRIPT = "https://accounts.google.com/gsi/client";
const GOOGLE_SCRIPT_TIMEOUT_MS = 20_000;
const GOOGLE_TOKEN_TIMEOUT_MS = 2 * 60_000;
const DRIVE_APPDATA_SCOPE = "https://www.googleapis.com/auth/drive.appdata";

export interface GoogleTokenResponse {
  readonly access_token?: string;
  readonly expires_in?: number;
  readonly error?: string;
  readonly error_description?: string;
}

export interface GoogleTokenConfig {
  readonly client_id: string;
  readonly scope: string;
  readonly callback: (response: GoogleTokenResponse) => void;
  readonly error_callback?: (error: {
    readonly type?: string;
    readonly message?: string;
  }) => void;
}

export interface GoogleTokenClient {
  requestAccessToken(options?: { readonly prompt?: string }): void;
}

export interface GoogleOAuth2 {
  initTokenClient(config: GoogleTokenConfig): GoogleTokenClient;
}

/** Structural subset of the Google Identity Services global. */
export interface GoogleAccounts {
  readonly accounts?: {
    readonly oauth2?: GoogleOAuth2;
  };
}

export interface GoogleTokenSessionOptions {
  readonly clientId: string;
  readonly scope?: string;
  /** Test seam; production loads the Google Identity Services script. */
  readonly google?: GoogleAccounts;
  readonly now?: () => number;
  readonly timeoutMs?: number;
}

export interface GoogleTokenSession {
  /** Opens the Google consent popup and resolves once a token is available. */
  connect(): Promise<void>;
  accessToken(): Promise<string>;
  isConnected(): boolean;
  disconnect(): void;
}

let scriptPromise: Promise<GoogleAccounts> | undefined;

function currentGoogle(): GoogleAccounts | undefined {
  return (globalThis as { google?: GoogleAccounts }).google;
}

/**
 * Loads the Google Identity Services client. Only the token flow is used: a
 * static application cannot keep the client secret that Google's authorization
 * code exchange requires for web clients.
 */
function loadGoogleIdentity(): Promise<GoogleAccounts> {
  const existing = currentGoogle();
  if (existing?.accounts?.oauth2 !== undefined) {
    return Promise.resolve(existing);
  }
  scriptPromise ??= new Promise<GoogleAccounts>((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(
        new SyncProviderConfigurationError(
          "Google sign-in is unavailable in this environment.",
        ),
      );
      return;
    }
    const script = document.createElement("script");
    script.src = GOOGLE_IDENTITY_SCRIPT;
    script.async = true;
    script.defer = true;
    const timer = setTimeout(() => {
      scriptPromise = undefined;
      reject(
        new SyncProviderConfigurationError(
          "Google sign-in took too long to load. Check the network connection and try again.",
        ),
      );
    }, GOOGLE_SCRIPT_TIMEOUT_MS);
    script.addEventListener("load", () => {
      clearTimeout(timer);
      const loaded = currentGoogle();
      if (loaded?.accounts?.oauth2 === undefined) {
        scriptPromise = undefined;
        reject(
          new SyncProviderConfigurationError(
            "Google sign-in loaded without its token client.",
          ),
        );
        return;
      }
      resolve(loaded);
    });
    script.addEventListener("error", () => {
      clearTimeout(timer);
      scriptPromise = undefined;
      reject(
        new SyncProviderConfigurationError(
          "Google sign-in could not be loaded. Check the network connection and try again.",
        ),
      );
    });
    document.head.append(script);
  });
  return scriptPromise;
}

/**
 * Starts loading the Google Identity Services client before the user presses
 * Connect. The token popup must open from a user gesture, and awaiting a cold
 * script download can lose that activation in stricter browsers.
 */
export function preloadGoogleIdentity(): void {
  void loadGoogleIdentity().catch(() => {
    // Connect reports a visible error if the script still cannot load.
  });
}

interface StoredToken {
  readonly accessToken: string;
  readonly expiresAt?: number;
}

/**
 * Google Drive access token held in page memory only. Google's browser token
 * flow does not issue a refresh token, so an expired token requires another
 * consent popup.
 */
export function createGoogleTokenSession(
  options: GoogleTokenSessionOptions,
): GoogleTokenSession {
  const clientId = options.clientId.trim();
  if (clientId.length === 0) {
    throw new SyncProviderConfigurationError("An OAuth client ID is required.");
  }
  const scope = options.scope ?? DRIVE_APPDATA_SCOPE;
  if (scope.trim().length === 0) {
    throw new SyncProviderConfigurationError(
      "A Google Drive authorization scope is required.",
    );
  }
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? GOOGLE_TOKEN_TIMEOUT_MS;
  let token: StoredToken | undefined;
  let connecting: Promise<void> | undefined;

  function expireIfNeeded(): void {
    if (token?.expiresAt !== undefined && token.expiresAt <= now()) {
      token = undefined;
    }
  }

  async function requestToken(): Promise<void> {
    const google = options.google ?? (await loadGoogleIdentity());
    const oauth2 = google.accounts?.oauth2;
    if (oauth2 === undefined) {
      throw new SyncProviderConfigurationError(
        "Google sign-in is not available in this browser.",
      );
    }
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = (action: () => void): void => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        action();
      };
      const timer = setTimeout(() => {
        finish(() =>
          reject(
            new SyncProviderAuthError(
              "Google authorization was not completed. Try connecting again.",
            ),
          ),
        );
      }, timeoutMs);
      const client = oauth2.initTokenClient({
        client_id: clientId,
        scope,
        callback: (response) => {
          finish(() => {
            if (
              response.error !== undefined ||
              response.access_token === undefined ||
              response.access_token.length === 0
            ) {
              reject(
                new SyncProviderAuthError(
                  response.error_description ??
                    "Google authorization was not granted.",
                ),
              );
              return;
            }
            const expiresIn = response.expires_in;
            token = {
              accessToken: response.access_token,
              ...(typeof expiresIn === "number" &&
              Number.isFinite(expiresIn) &&
              expiresIn > 0
                ? { expiresAt: now() + expiresIn * 1000 }
                : {}),
            };
            resolve();
          });
        },
        error_callback: (error) => {
          finish(() =>
            reject(
              new SyncProviderAuthError(
                error.message ?? "Google authorization failed.",
              ),
            ),
          );
        },
      });
      try {
        client.requestAccessToken({ prompt: "consent" });
      } catch {
        finish(() =>
          reject(
            new SyncProviderAuthError(
              "Google authorization could not be started.",
            ),
          ),
        );
      }
    });
  }

  return {
    async connect() {
      connecting ??= requestToken().finally(() => {
        connecting = undefined;
      });
      await connecting;
    },
    async accessToken() {
      expireIfNeeded();
      if (token === undefined) {
        throw new SyncProviderAuthError(
          "Google Drive authorization expired. Connect it again.",
        );
      }
      return token.accessToken;
    },
    isConnected() {
      expireIfNeeded();
      return token !== undefined;
    },
    disconnect() {
      token = undefined;
    },
  };
}
