import { describe, expect, it } from "vitest";
import { loadConfiguration } from "../../src/core/configuration";

describe("loadConfiguration", () => {
  it("derives the base URL from a nested GitHub Pages path", () => {
    const config = loadConfiguration("web", {
      href: "https://example.github.io/truelingo/index.html",
      protocol: "https:",
    });

    expect(config.baseUrl.href).toBe("https://example.github.io/truelingo/");
    expect(config.serviceWorkerEnabled).toBe(true);
  });

  it("enables the Service Worker only for HTTP web runtimes", () => {
    expect(
      loadConfiguration("web", {
        href: "http://localhost:5173/",
        protocol: "http:",
      }).serviceWorkerEnabled,
    ).toBe(true);

    expect(
      loadConfiguration("standalone", {
        href: "file:///tmp/truelingo/index.html",
        protocol: "file:",
      }).serviceWorkerEnabled,
    ).toBe(false);

    expect(
      loadConfiguration("web", {
        href: "file:///tmp/truelingo/index.html",
        protocol: "file:",
      }).serviceWorkerEnabled,
    ).toBe(false);
  });
});
