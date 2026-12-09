import type { AppConfiguration } from "../core/configuration";
import type { OfflineStatus } from "../core/status";

interface CacheStatusMessage {
  readonly type: "CACHE_STATUS_RESULT";
  readonly ready: boolean;
  readonly version: string;
  readonly cached: number;
  readonly total: number;
  readonly missing: readonly string[];
}

interface OfflineManagerOptions {
  readonly config: AppConfiguration;
  readonly onChange: (status: OfflineStatus) => void;
}

export interface OfflineManager {
  register(): Promise<void>;
  checkForUpdate(): Promise<void>;
  applyUpdate(): void;
  getStatus(): OfflineStatus;
}

function unsupportedStatus(detail: string): OfflineStatus {
  return {
    supported: false,
    state: "unsupported",
    ready: false,
    updateAvailable: false,
    detail,
  };
}

function isCacheStatusMessage(value: unknown): value is CacheStatusMessage {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    candidate.type === "CACHE_STATUS_RESULT" &&
    typeof candidate.ready === "boolean" &&
    typeof candidate.version === "string" &&
    typeof candidate.cached === "number" &&
    typeof candidate.total === "number" &&
    Array.isArray(candidate.missing)
  );
}

function waitForActiveRegistration(
  timeoutMs: number,
): Promise<ServiceWorkerRegistration> {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      reject(new Error("The Service Worker did not activate in time."));
    }, timeoutMs);

    navigator.serviceWorker.ready.then(
      (registration) => {
        window.clearTimeout(timeout);
        resolve(registration);
      },
      (error: unknown) => {
        window.clearTimeout(timeout);
        reject(error);
      },
    );
  });
}

function requestCacheStatus(
  worker: ServiceWorker,
): Promise<CacheStatusMessage> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = window.setTimeout(() => {
      channel.port1.close();
      reject(new Error("Timed out while checking the offline cache."));
    }, 5000);

    channel.port1.onmessage = (event: MessageEvent<unknown>) => {
      window.clearTimeout(timeout);
      channel.port1.close();

      if (isCacheStatusMessage(event.data)) {
        resolve(event.data);
        return;
      }

      reject(new Error("The Service Worker returned an invalid cache status."));
    };

    worker.postMessage({ type: "CACHE_STATUS" }, [channel.port2]);
  });
}

export function createOfflineManager(
  options: OfflineManagerOptions,
): OfflineManager {
  const { config, onChange } = options;
  let status: OfflineStatus = config.serviceWorkerEnabled
    ? {
        supported: true,
        state: "checking",
        ready: false,
        updateAvailable: false,
        detail: "Checking Service Worker support.",
      }
    : unsupportedStatus(
        config.runtime === "standalone"
          ? "Standalone mode does not use a Service Worker. Bundled files are available directly."
          : "Offline caching requires an HTTP or HTTPS origin.",
      );

  let registration: ServiceWorkerRegistration | null = null;
  let registered = false;

  const publish = (next: OfflineStatus): void => {
    status = next;
    onChange(next);
  };

  const watchForUpdates = (current: ServiceWorkerRegistration): void => {
    current.addEventListener("updatefound", () => {
      const installing = current.installing;
      if (installing === null || navigator.serviceWorker.controller === null) {
        return;
      }

      installing.addEventListener("statechange", () => {
        if (
          installing.state === "installed" &&
          current.waiting !== null &&
          status.ready
        ) {
          publish({
            ...status,
            updateAvailable: true,
            detail: "A new application version is cached. Reload to use it.",
          });
        }
      });
    });
  };

  return {
    getStatus() {
      return status;
    },

    async register() {
      if (!config.serviceWorkerEnabled) {
        return;
      }

      if (!("serviceWorker" in navigator)) {
        publish(
          unsupportedStatus("This browser does not support Service Workers."),
        );
        return;
      }

      if (registered) {
        return;
      }
      registered = true;

      publish({
        ...status,
        state: "registering",
        detail: "Registering the offline cache.",
      });

      try {
        registration = await navigator.serviceWorker.register(
          new URL("sw.js", config.baseUrl),
          { scope: config.baseUrl.pathname },
        );
        watchForUpdates(registration);

        const readyRegistration = await waitForActiveRegistration(10_000);
        const activeWorker =
          readyRegistration.active ??
          readyRegistration.waiting ??
          readyRegistration.installing;

        if (activeWorker === null) {
          throw new Error("The Service Worker did not become active.");
        }

        const cacheStatus = await requestCacheStatus(activeWorker);
        publish({
          supported: true,
          state: "ready",
          ready: cacheStatus.ready,
          version: cacheStatus.version,
          cached: cacheStatus.cached,
          total: cacheStatus.total,
          missing: cacheStatus.missing,
          updateAvailable: status.updateAvailable,
          detail: cacheStatus.ready
            ? "Offline cache verified. The app can reload without a network."
            : `${cacheStatus.missing.length} required file(s) are missing from the offline cache.`,
        });
      } catch (error) {
        publish({
          supported: true,
          state: "error",
          ready: false,
          updateAvailable: false,
          detail:
            error instanceof Error
              ? error.message
              : "Offline caching could not be initialized.",
        });
      }
    },

    async checkForUpdate() {
      if (registration === null) {
        return;
      }

      try {
        await registration.update();
        if (registration.waiting !== null && status.ready) {
          publish({
            ...status,
            updateAvailable: true,
            detail: "A new application version is cached. Reload to use it.",
          });
        }
      } catch (error) {
        publish({
          ...status,
          detail:
            error instanceof Error ? error.message : "The update check failed.",
        });
      }
    },

    applyUpdate() {
      const waiting = registration?.waiting;
      if (waiting === null || waiting === undefined) {
        return;
      }

      navigator.serviceWorker.addEventListener(
        "controllerchange",
        () => window.location.reload(),
        { once: true },
      );
      waiting.postMessage({ type: "SKIP_WAITING" });
    },
  };
}
