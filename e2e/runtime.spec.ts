import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";

const rootUrl = "http://127.0.0.1:4173/";
const subpathUrl = "http://127.0.0.1:4173/truelingo/";

async function waitForReady(page: import("@playwright/test").Page) {
  await page.waitForFunction(() => window.__TRUELINGO_READY__ === true);
  const chooser = page.getByRole("dialog");
  if (await chooser.isVisible()) {
    await chooser.getByRole("button", { name: "日本語 (Japanese)" }).click();
  }
}

async function waitForOfflineReady(page: import("@playwright/test").Page) {
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(
    page.getByRole("heading", { name: "Runtime information" }),
  ).toBeVisible();
  await expect(
    page.locator('[data-status-field="offline-state"]').first(),
  ).toHaveText("Ready", { timeout: 20_000 });
}

test("root deployment renders the shell, routes, and refresh-safe hashes", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);

  await expect(
    page.getByRole("heading", { name: /Japanese habit/i }),
  ).toBeVisible();
  await expect(page.locator(".brand__name")).toHaveText("TrueLingo");
  await expect(page.locator("footer")).toHaveCount(0);

  // The skip link is an in-page anchor, not an application route.
  await page.getByRole("link", { name: "Skip to content" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main-content$/);
  await expect(
    page.getByRole("heading", { name: /Japanese habit/i }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toHaveCount(0);

  await page.getByRole("link", { name: "Library" }).click();
  await expect(
    page.getByRole("heading", { name: "Content library" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Hiragana Vowels" }),
  ).toBeVisible();

  await page.goto(`${rootUrl}#/library/ja-kana-hiragana-vowels`);
  await page.reload();
  await waitForReady(page);
  await expect(page.getByText("あ", { exact: true })).toBeVisible();
  await expect(page.getByText("ja:kana:hiragana:vowel:0001")).toBeVisible();

  await page.goto(`${rootUrl}#/does-not-exist`);
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
});

test("GitHub Pages-style repository subpath works and reloads offline", async ({
  page,
  context,
}) => {
  const failedRequests: string[] = [];
  page.on("response", (response) => {
    if (response.status() >= 400) {
      failedRequests.push(`${response.status()} ${response.url()}`);
    }
  });

  await page.goto(subpathUrl);
  await waitForReady(page);
  await expect(page.locator(".brand__name")).toHaveText("TrueLingo");
  await expect(
    page.getByRole("heading", { name: /Japanese habit/i }),
  ).toBeVisible();

  const scope = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return registration?.scope ?? null;
  });
  expect(scope).toContain("/truelingo/");
  expect(failedRequests).toEqual([]);

  await waitForOfflineReady(page);
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(
    page.getByRole("heading", { name: "Runtime information" }),
  ).toBeVisible();
  await expect(
    page.locator('[data-status-field="storage-mode"]').first(),
  ).toHaveText("IndexedDB");
  await expect(
    page.locator('[data-status-field="offline-version"]').first(),
  ).not.toHaveText("—");

  await page.getByRole("link", { name: "Library" }).click();
  await expect(
    page.getByRole("heading", { name: "Hiragana Vowels" }),
  ).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await waitForReady(page);
  await expect(page.locator(".brand__name")).toHaveText("TrueLingo");
  await expect(
    page.getByRole("heading", { name: "Hiragana Vowels" }),
  ).toBeVisible();
  await page.goto(`${subpathUrl}#/library/ja-kana-hiragana-vowels`);
  await waitForReady(page);
  await expect(page.getByText("あ", { exact: true })).toBeVisible();
  await expect(page.getByText("ja:kana:hiragana:vowel:0001")).toBeVisible();
  await context.setOffline(false);
});

test("theme toggle switches light and dark and persists the choice", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);

  const initial = await page.evaluate(
    () => document.documentElement.dataset.theme ?? "light",
  );
  const target = initial === "dark" ? "light" : "dark";
  await page
    .getByRole("button", { name: new RegExp(`Switch to ${target} theme`) })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.dataset.theme ?? "light"),
    )
    .toBe(target);
  expect(
    await page.evaluate(() => localStorage.getItem("truelingo.theme")),
  ).toBe(target);

  await page.reload();
  await waitForReady(page);
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.dataset.theme ?? "light"),
    )
    .toBe(target);
  await page
    .getByRole("button", { name: new RegExp(`Switch to ${initial} theme`) })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.dataset.theme ?? "light"),
    )
    .toBe(initial);
});

test("narrow viewport keeps the dashboard inside the screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(rootUrl);
  await waitForReady(page);

  await expect(
    page.getByRole("heading", { name: /Japanese habit/i }),
  ).toBeVisible();
  await expect(page.locator(".level-card")).toHaveCount(5);
  await expect(
    page.getByRole("button", { name: /Switch to (dark|light) theme/ }),
  ).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("dashboard level decks open migrated JLPT collections", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);

  await expect(
    page.getByRole("heading", { name: "JLPT reading decks" }),
  ).toBeVisible();
  await expect(page.locator(".level-card")).toHaveCount(5);
  await page.getByRole("link", { name: /N5 Beginner/ }).click();
  await expect(
    page.getByRole("heading", { name: "JLPT N5 Reading Quiz" }),
  ).toBeVisible();
  await expect(page.locator(".item-list__item")).toHaveCount(218);
});

test("root deployment reloads from the Service Worker cache while offline", async ({
  page,
  context,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);
  await waitForOfflineReady(page);

  await context.setOffline(true);
  await page.goto(`${rootUrl}#/library/ja-kana-hiragana-vowels`);
  await waitForReady(page);
  await expect(page.getByText("あ", { exact: true })).toBeVisible();

  const kanjiId = encodeURIComponent("ja:kanji:foundation:0001");
  await page.goto(`${rootUrl}#/library/ja-kanji-foundation/item/${kanjiId}`);
  await waitForReady(page);
  await expect(
    page.getByRole("heading", { name: "Kanji details" }),
  ).toBeVisible();
  const strokeOrder = page.getByRole("img", { name: /Stroke order for 駅/ });
  await expect(strokeOrder).toBeVisible();
  await expect
    .poll(() =>
      strokeOrder.evaluate(
        (element) => (element as HTMLImageElement).naturalWidth,
      ),
    )
    .toBeGreaterThan(0);
  await context.setOffline(false);
});

test("applies a waiting Service Worker update from the settings panel", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);
  await waitForOfflineReady(page);

  const swFile = resolve(process.cwd(), "dist/sw.js");
  const original = await readFile(swFile, "utf8");
  try {
    // A byte change is what browsers use to detect a new Service Worker.
    await writeFile(swFile, `${original}\n// e2e update ${Date.now()}\n`);

    await page.getByRole("button", { name: "Check for updates" }).click();
    await expect(
      page.locator('[data-status-field="offline-update"]').first(),
    ).toHaveText("Available", { timeout: 20_000 });

    await page.getByRole("button", { name: "Reload with update" }).click();
    await waitForReady(page);
    await expect(
      page.locator('[data-status-field="offline-state"]').first(),
    ).toHaveText("Ready", { timeout: 20_000 });
    await expect(
      page.locator('[data-status-field="offline-update"]').first(),
    ).toHaveText("None");
  } finally {
    await writeFile(swFile, original);
  }
});

test("standalone build works from file:// without network or ES modules", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (url.startsWith("http://") || url.startsWith("https://")) {
      requests.push(url);
    }
  });

  const standaloneUrl = pathToFileURL(
    resolve(process.cwd(), "standalone/index.html"),
  ).href;

  await page.goto(standaloneUrl);
  await waitForReady(page);

  await expect(page.locator(".brand__name")).toHaveText("TrueLingo");
  await expect(
    page.getByRole("heading", { name: /Japanese habit/i }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Library" }).click();
  await expect(
    page.getByRole("heading", { name: "Hiragana Vowels" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(
    page.getByRole("heading", { name: "Runtime information" }),
  ).toBeVisible();
  await expect(
    page.locator('[data-status-field="storage-mode"]').first(),
  ).toHaveText("IndexedDB");

  await page.getByRole("link", { name: "Study", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Study sets", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "New study set", exact: true }).click();
  await page.locator("#study-set-name").fill("Standalone set");
  await page.getByRole("checkbox", { name: /Hiragana Vowels/ }).check();
  await page.getByRole("button", { name: "Create study set" }).click();
  await expect(
    page.getByRole("heading", { name: "Standalone set", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Start session" }).click();
  await expect(page.locator("#study-answer")).toBeVisible();

  await page.goto(`${standaloneUrl}#/library/ja-kana-hiragana-vowels`);
  await page.reload();
  await waitForReady(page);
  await expect(page.getByText("あ", { exact: true })).toBeVisible();

  expect(requests).toEqual([]);
});
