export type RuntimeMode = "web" | "standalone";

export interface AppConfiguration {
  readonly runtime: RuntimeMode;
  readonly appName: string;
  readonly version: string;
  readonly buildTimestamp: string;
  readonly baseUrl: URL;
  readonly serviceWorkerEnabled: boolean;
}

interface LocationLike {
  readonly href: string;
  readonly protocol: string;
}

/**
 * Runtime configuration is deliberately small. Build-time values are injected
 * by Vite; the base URL is derived from the current document so repository
 * subpaths do not need to be hardcoded.
 */
export function loadConfiguration(
  runtime: RuntimeMode,
  locationLike: LocationLike = window.location,
): AppConfiguration {
  const baseUrl = new URL(".", locationLike.href);
  const isHttp = /^https?:$/.test(locationLike.protocol);

  // Only production builds emit sw.js; avoid a 404 in development.
  const isDevelopment = __BUILD_MODE__ === "development";
  return {
    runtime,
    appName: "TrueLingo",
    version: __APP_VERSION__,
    buildTimestamp: __BUILD_TIMESTAMP__,
    baseUrl,
    serviceWorkerEnabled: runtime === "web" && isHttp && !isDevelopment,
  };
}
