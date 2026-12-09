export interface ParsedHash {
  readonly path: string;
  readonly query: URLSearchParams;
}

export interface RouteContext {
  readonly path: string;
  readonly params: Readonly<Record<string, string>>;
  readonly query: URLSearchParams;
}

export interface RouteDefinition {
  readonly id: string;
  readonly path: string;
  readonly title: string;
  readonly navId?: string;
  /**
   * Optional asynchronous preparation, such as loading the content a view
   * needs. The router awaits it before calling the synchronous view.
   */
  readonly prepare?: (context: RouteContext) => Promise<void>;
  readonly view: (context: RouteContext) => HTMLElement;
}

export interface RouteMatch {
  readonly route: RouteDefinition;
  readonly context: RouteContext;
}

export function normalizePath(path: string): string {
  const withoutQuery = path.split("?")[0] ?? "/";
  const withLeadingSlash = withoutQuery.startsWith("/")
    ? withoutQuery
    : `/${withoutQuery}`;

  if (withLeadingSlash === "/") {
    return "/";
  }

  return withLeadingSlash.replace(/\/+$/, "") || "/";
}

export function parseHash(hash: string): ParsedHash {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const queryStart = raw.indexOf("?");
  const pathPart = queryStart === -1 ? raw : raw.slice(0, queryStart);
  const queryPart = queryStart === -1 ? "" : raw.slice(queryStart + 1);

  return {
    path: normalizePath(pathPart || "/"),
    query: new URLSearchParams(queryPart),
  };
}

/**
 * Application routes always use the "#/" prefix. A bare fragment such as
 * "#main-content" is an in-page anchor and must not be treated as a route.
 */
export function isRouteHash(hash: string): boolean {
  return hash === "" || hash === "#" || hash.startsWith("#/");
}

function decodeParam(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function matchRoute(
  routes: readonly RouteDefinition[],
  path: string,
  query: URLSearchParams = new URLSearchParams(),
): RouteMatch | null {
  const normalized = normalizePath(path);
  const pathSegments = normalized.split("/").filter(Boolean);

  for (const route of routes) {
    const routeSegments = normalizePath(route.path).split("/").filter(Boolean);
    if (routeSegments.length !== pathSegments.length) {
      continue;
    }

    const params: Record<string, string> = {};
    let matches = true;

    for (let index = 0; index < routeSegments.length; index += 1) {
      const routeSegment = routeSegments[index];
      const pathSegment = pathSegments[index];

      if (routeSegment === undefined || pathSegment === undefined) {
        matches = false;
        break;
      }

      if (routeSegment.startsWith(":")) {
        params[routeSegment.slice(1)] = decodeParam(pathSegment);
        continue;
      }

      if (routeSegment !== pathSegment) {
        matches = false;
        break;
      }
    }

    if (matches) {
      return {
        route,
        context: {
          path: normalized,
          params,
          query,
        },
      };
    }
  }

  return null;
}

export interface HashEnvironment {
  getHash(): string;
  setHash(hash: string): void;
  replaceHash(hash: string): void;
  subscribe(listener: () => void): () => void;
}

export interface RouterOptions {
  readonly routes: readonly RouteDefinition[];
  readonly outlet: HTMLElement;
  readonly notFound: (context: RouteContext) => HTMLElement;
  readonly onNavigate?: (match: RouteMatch | null, path: string) => void;
  readonly environment?: HashEnvironment;
}

export interface Router {
  start(): void;
  stop(): void;
  navigate(path: string, options?: { replace?: boolean }): void;
  refresh(): void;
}

export function createBrowserHashEnvironment(
  target: Window = window,
): HashEnvironment {
  return {
    getHash: () => target.location.hash,
    setHash: (hash) => {
      target.location.hash = hash;
    },
    replaceHash: (hash) => {
      target.history.replaceState(null, "", hash);
      target.dispatchEvent(new HashChangeEvent("hashchange"));
    },
    subscribe: (listener) => {
      target.addEventListener("hashchange", listener);
      return () => target.removeEventListener("hashchange", listener);
    },
  };
}

function toHash(path: string): string {
  const queryIndex = path.indexOf("?");
  if (queryIndex === -1) {
    return `#${normalizePath(path)}`;
  }
  const query = path.slice(queryIndex);
  return `#${normalizePath(path.slice(0, queryIndex))}${query}`;
}

export function createRouter(options: RouterOptions): Router {
  const environment = options.environment ?? createBrowserHashEnvironment();
  let unsubscribe: (() => void) | null = null;
  let hasRendered = false;
  let renderVersion = 0;

  const render = (): void => {
    const hash = environment.getHash();
    const routeHash = isRouteHash(hash);

    // Bare fragments are handled by the browser as in-page anchors. Keep the
    // current view so the skip link does not navigate to the not-found page.
    if (!routeHash && hasRendered) {
      return;
    }

    const { path, query } = routeHash
      ? parseHash(hash)
      : { path: "/", query: new URLSearchParams() };
    const match = matchRoute(options.routes, path, query);
    hasRendered = true;
    const version = ++renderVersion;

    const mount = (): void => {
      if (version !== renderVersion) {
        return;
      }
      if (match) {
        options.outlet.replaceChildren(match.route.view(match.context));
        if (globalThis.document !== undefined) {
          globalThis.document.title = `${match.route.title} · TrueLingo`;
        }
      } else {
        options.outlet.replaceChildren(
          options.notFound({ path, params: {}, query }),
        );
        if (globalThis.document !== undefined) {
          globalThis.document.title = "Page not found · TrueLingo";
        }
      }
      options.onNavigate?.(match, path);
    };

    if (match?.route.prepare === undefined) {
      mount();
      return;
    }

    void match.route
      .prepare(match.context)
      .catch((error: unknown) => {
        // A failed preparation must not strand the previous route; the
        // synchronous view below reports any missing data itself.
        console.warn("TrueLingo route preparation failed", error);
      })
      .finally(mount);
  };

  return {
    start() {
      if (unsubscribe !== null) {
        return;
      }
      unsubscribe = environment.subscribe(render);
      render();
    },
    stop() {
      unsubscribe?.();
      unsubscribe = null;
    },
    navigate(path, navigateOptions) {
      const hash = toHash(path);
      if (navigateOptions?.replace === true) {
        environment.replaceHash(hash);
        return;
      }
      environment.setHash(hash);
    },
    refresh: render,
  };
}
