import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";

const rootUrl = "http://127.0.0.1:4173/";

const backupFixture = {
  format: "truelingo-backup",
  schemaVersion: 1,
  appVersion: "0.1.0",
  exportedAt: "2026-01-01T00:00:00.000Z",
  data: {
    studySets: [
      {
        id: "e2e-study-set",
        name: "E2E Study Set",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    progress: [],
    reviewHistory: [],
    settings: [],
    bookmarks: [],
    notes: [],
    installedPacks: [],
    customCollections: [],
    customItems: [],
  },
};

async function waitForReady(page: import("@playwright/test").Page) {
  await page.waitForFunction(() => window.__TRUELINGO_READY__ === true);
  const chooser = page.getByRole("dialog");
  if (await chooser.isVisible()) {
    await chooser.getByRole("button", { name: "日本語 (Japanese)" }).click();
  }
}

async function openSettings(page: import("@playwright/test").Page) {
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(
    page.getByRole("heading", { name: "Runtime information" }),
  ).toBeVisible();
}

async function importFixture(page: import("@playwright/test").Page) {
  await page.locator('input[type="file"]').setInputFiles({
    name: "truelingo-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backupFixture)),
  });
  await expect(
    page.getByRole("status").filter({ hasText: "Backup merged" }),
  ).toHaveText(/1 record\(s\) added, 0 existing record\(s\) kept/);
}

async function readExportedBackup(
  page: import("@playwright/test").Page,
): Promise<{
  readonly data: { readonly studySets: readonly { id: string }[] };
}> {
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup" }).click();
  const download = await downloadPromise;
  const path = await download.path();
  if (path === null) {
    throw new Error("The exported backup did not produce a local file.");
  }
  const text = await readFile(path, "utf8");
  return JSON.parse(text) as {
    readonly data: { readonly studySets: readonly { id: string }[] };
  };
}

test("IndexedDB persists imported data across a reload and exports it", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);
  await openSettings(page);

  await expect(
    page.locator('[data-status-field="storage-mode"]').first(),
  ).toHaveText("IndexedDB");
  await expect(
    page.locator('[data-status-field="storage-persistent"]').first(),
  ).toHaveText("Yes");

  await importFixture(page);

  await page.reload();
  await waitForReady(page);
  await expect(
    page.getByRole("heading", { name: "Runtime information" }),
  ).toBeVisible();
  await expect(
    page.locator('[data-status-field="storage-mode"]').first(),
  ).toHaveText("IndexedDB");

  const exported = await readExportedBackup(page);
  expect(exported.data.studySets.map((set) => set.id)).toContain(
    "e2e-study-set",
  );
});

test("memory fallback is reported and still supports backup import and export", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      value: undefined,
    });
  });

  await page.goto(rootUrl);
  await waitForReady(page);
  await openSettings(page);

  await expect(
    page.locator('[data-status-field="storage-mode"]').first(),
  ).toHaveText("In-memory");
  await expect(
    page.locator('[data-status-field="storage-persistent"]').first(),
  ).toHaveText("No");
  await expect(
    page.locator('[data-status-field="storage-detail"]').first(),
  ).toHaveText(/in-memory storage/i);
  await expect(page.getByText(/In-memory storage is active/i)).toBeVisible();

  await importFixture(page);
  const exported = await readExportedBackup(page);
  expect(exported.data.studySets.map((set) => set.id)).toContain(
    "e2e-study-set",
  );
});

test("standalone file origins persist IndexedDB data across a reload", async ({
  page,
}) => {
  const standaloneUrl = pathToFileURL(
    resolve(process.cwd(), "standalone/index.html"),
  ).href;

  await page.goto(standaloneUrl);
  await waitForReady(page);
  await openSettings(page);

  await expect(
    page.locator('[data-status-field="storage-mode"]').first(),
  ).toHaveText("IndexedDB");

  await importFixture(page);
  await page.reload();
  await waitForReady(page);
  await expect(
    page.getByRole("heading", { name: "Runtime information" }),
  ).toBeVisible();

  const exported = await readExportedBackup(page);
  expect(exported.data.studySets.map((set) => set.id)).toContain(
    "e2e-study-set",
  );
});
