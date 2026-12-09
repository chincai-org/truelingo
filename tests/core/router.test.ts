import { describe, expect, it, vi } from "vitest";
import {
  createRouter,
  isRouteHash,
  matchRoute,
  normalizePath,
  parseHash,
  type RouteDefinition,
} from "../../src/core/router";

const routes: readonly RouteDefinition[] = [
  {
    id: "home",
    path: "/",
    title: "Home",
    view: () => document.createElement("div"),
  },
  {
    id: "library",
    path: "/library",
    title: "Library",
    view: () => document.createElement("div"),
  },
  {
    id: "collection",
    path: "/library/:collectionId",
    title: "Collection",
    view: () => document.createElement("div"),
  },
];

describe("normalizePath", () => {
  it("normalizes empty, relative, and trailing-slash paths", () => {
    expect(normalizePath("")).toBe("/");
    expect(normalizePath("library")).toBe("/library");
    expect(normalizePath("/library/")).toBe("/library");
    expect(normalizePath("///")).toBe("/");
  });
});

describe("parseHash", () => {
  it("parses path and query parameters", () => {
    const parsed = parseHash("#/library/ja-kana?view=grid&level=N5");
    expect(parsed.path).toBe("/library/ja-kana");
    expect(parsed.query.get("view")).toBe("grid");
    expect(parsed.query.get("level")).toBe("N5");
  });

  it("treats an empty hash as the root path", () => {
    expect(parseHash("").path).toBe("/");
    expect(parseHash("#").path).toBe("/");
  });
});

describe("isRouteHash", () => {
  it("accepts application routes and rejects bare in-page fragments", () => {
    expect(isRouteHash("")).toBe(true);
    expect(isRouteHash("#")).toBe(true);
    expect(isRouteHash("#/library")).toBe(true);
    expect(isRouteHash("#main-content")).toBe(false);
    expect(isRouteHash("#section-2")).toBe(false);
  });
});

describe("matchRoute", () => {
  it("matches the root route", () => {
    const match = matchRoute(routes, "/");
    expect(match?.route.id).toBe("home");
    expect(match?.context.params).toEqual({});
  });

  it("matches static routes and ignores a trailing slash", () => {
    const match = matchRoute(routes, "/library/");
    expect(match?.route.id).toBe("library");
  });

  it("extracts and decodes route parameters", () => {
    const match = matchRoute(routes, "/library/ja%3Akana");
    expect(match?.route.id).toBe("collection");
    expect(match?.context.params.collectionId).toBe("ja:kana");
  });

  it("returns null for unknown routes", () => {
    expect(matchRoute(routes, "/missing")).toBeNull();
    expect(matchRoute(routes, "/library/a/extra")).toBeNull();
  });
});

describe("createRouter navigation", () => {
  it("keeps query parameters when navigating", () => {
    const hashes: string[] = [];
    const router = createRouter({
      routes,
      outlet: {} as HTMLElement,
      notFound: () => ({}) as HTMLElement,
      environment: {
        getHash: () => "",
        setHash: (hash) => {
          hashes.push(hash);
        },
        replaceHash: (hash) => {
          hashes.push(hash);
        },
        subscribe: () => () => undefined,
      },
    });

    router.navigate("/library?view=grid&level=N5");

    expect(hashes).toEqual(["#/library?view=grid&level=N5"]);
  });

  it("awaits route preparation before mounting the view", async () => {
    const events: string[] = [];
    let children = 0;
    const outlet = {
      replaceChildren: (...nodes: Node[]) => {
        children += nodes.length;
      },
    } as unknown as HTMLElement;
    const router = createRouter({
      routes: [
        {
          id: "slow",
          path: "/slow",
          title: "Slow",
          prepare: async () => {
            events.push("prepare");
            await Promise.resolve();
            events.push("prepared");
          },
          view: () => {
            events.push("view");
            return {} as HTMLElement;
          },
        },
      ],
      outlet,
      notFound: () => ({}) as HTMLElement,
      environment: {
        getHash: () => "#/slow",
        setHash: () => undefined,
        replaceHash: () => undefined,
        subscribe: () => () => undefined,
      },
    });

    router.start();
    expect(events).toEqual(["prepare"]);
    await vi.waitFor(() => expect(children).toBe(1));
    expect(events).toEqual(["prepare", "prepared", "view"]);
  });
});
