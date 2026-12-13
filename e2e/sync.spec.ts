import { expect, test } from "@playwright/test";

const rootUrl = "http://127.0.0.1:4173/";
const syncUrl = "https://dav.example.test/truelingo/sync.json";

const backupFixture = {
  format: "truelingo-backup",
  schemaVersion: 1,
  appVersion: "0.1.0",
  exportedAt: "2026-01-01T00:00:00.000Z",
  data: {
    studySets: [
      {
        id: "e2e-sync-set",
        name: "E2E Sync Set",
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

test("conflict review keeps the chosen local version", async ({ page }) => {
  await page.goto(rootUrl);
  await waitForReady(page);
  await openSettings(page);

  await page.evaluate(async () => {
    const request = indexedDB.open("truelingo");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const timestamp = "2026-01-01T00:00:00.000Z";
    const base = {
      collectionIds: [],
      settings: {},
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const transaction = db.transaction(["studySets", "syncState"], "readwrite");
    transaction.objectStore("studySets").put({
      ...base,
      id: "conflict-set",
      name: "Local version",
      sync: { status: "pending", revision: 1 },
    });
    transaction.objectStore("syncState").put({
      id: "install",
      deviceId: "device-e2e",
      conflicts: [
        {
          store: "studySets",
          id: "conflict-set",
          local: {
            ...base,
            id: "conflict-set",
            name: "Local version",
            sync: { status: "pending", revision: 1 },
          },
          remote: {
            ...base,
            id: "conflict-set",
            name: "Remote version",
            sync: { status: "synced", revision: 1 },
          },
          detectedAt: timestamp,
        },
      ],
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  });

  await page.getByRole("link", { name: "Dashboard" }).click();
  await openSettings(page);
  await expect(page.getByText(/1 unresolved conflict/)).toBeVisible();
  await page.getByRole("button", { name: "Keep this device" }).click();

  await expect(
    page.getByRole("status").filter({ hasText: "Kept this device's version" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Keep this device" }),
  ).toHaveCount(0);

  const local = await page.evaluate(async () => {
    const request = indexedDB.open("truelingo");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction("studySets", "readonly");
    const record = transaction.objectStore("studySets").get("conflict-set");
    const value = await new Promise<unknown>((resolve, reject) => {
      record.onsuccess = () => resolve(record.result);
      record.onerror = () => reject(record.error);
    });
    db.close();
    return value;
  });

  expect(local).toMatchObject({
    name: "Local version",
    sync: { status: "pending", force: true },
  });
});

test("synchronization can be disabled and stays disabled after reload", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);
  await openSettings(page);

  const enabled = page.getByRole("checkbox", {
    name: "Enable synchronization on this device",
  });
  const auto = page.getByRole("checkbox", {
    name: /Synchronize automatically/,
  });
  await expect(enabled).toBeChecked();
  await expect(auto).not.toBeChecked();

  await enabled.uncheck();
  await expect(page.getByLabel("WebDAV document URL")).toBeDisabled();
  await expect(
    page.getByText("Synchronization is disabled on this device."),
  ).toBeVisible();

  await page.reload();
  await waitForReady(page);
  await openSettings(page);
  await expect(enabled).not.toBeChecked();
  await expect(page.getByLabel("WebDAV document URL")).toBeDisabled();

  await enabled.check();
  await expect(page.getByLabel("WebDAV document URL")).toBeEnabled();
});

test("provider choice swaps WebDAV fields for OAuth connect", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);
  await openSettings(page);

  await expect(page.getByLabel("WebDAV document URL")).toBeVisible();
  await expect(page.getByLabel("OAuth client ID")).toBeHidden();

  await page.getByRole("radio", { name: /^Google Drive/ }).check();

  await expect(page.getByLabel("WebDAV document URL")).toBeHidden();
  await expect(page.getByLabel("OAuth client ID")).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect" })).toBeVisible();
  await expect(
    page.getByText(/authorized JavaScript origins: http:\/\/127\.0\.0\.1:4173/),
  ).toBeVisible();
  await expect(page.getByLabel("Encryption passphrase")).toBeVisible();
  await expect(
    page.getByText("Not connected. Enter a client ID and connect"),
  ).toBeVisible();

  await page.getByRole("radio", { name: /^Dropbox/ }).check();
  await expect(
    page.getByText(/Register this exact redirect URI with the Dropbox app/),
  ).toBeVisible();

  await page.getByRole("radio", { name: /^WebDAV/ }).check();
  await expect(page.getByLabel("WebDAV document URL")).toBeVisible();
  await expect(page.getByLabel("OAuth client ID")).toBeHidden();
});

test("OAuth provider choice and client ID survive a reload", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);
  await openSettings(page);

  await page.getByRole("radio", { name: /^Google Drive/ }).check();
  await page.getByLabel("OAuth client ID").fill("public-client-123");

  await page.reload();
  await waitForReady(page);
  await openSettings(page);

  await expect(
    page.getByRole("radio", { name: /^Google Drive/ }),
  ).toBeChecked();
  await expect(page.getByLabel("OAuth client ID")).toHaveValue(
    "public-client-123",
  );
  await expect(
    page.getByText("Not connected. Enter a client ID and connect"),
  ).toBeVisible();
});

test("Google Drive connects through Google Identity Services in memory only", async ({
  page,
}) => {
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.google = {
        accounts: {
          oauth2: {
            initTokenClient: (config) => ({
              requestAccessToken: () =>
                config.callback({
                  access_token: "e2e-google-token",
                  expires_in: 3600,
                }),
            }),
          },
        },
      };`,
    }),
  );
  await page.goto(rootUrl);
  await waitForReady(page);
  await openSettings(page);

  await page.getByRole("radio", { name: /^Google Drive/ }).check();
  await page.getByLabel("OAuth client ID").fill("public-client-123");
  await page.getByRole("button", { name: "Connect" }).click();

  await expect(
    page.getByText("Connected to Google Drive for this tab.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Disconnect" })).toBeVisible();
  const stored = await page.evaluate(() => ({
    local: JSON.stringify(localStorage),
    session: JSON.stringify(sessionStorage),
  }));
  expect(stored.local).not.toContain("e2e-google-token");
  expect(stored.session).not.toContain("e2e-google-token");

  await page.reload();
  await waitForReady(page);
  await openSettings(page);
  await expect(
    page.getByText("Not connected. Enter a client ID and connect"),
  ).toBeVisible();
});

test("manual WebDAV synchronization encrypts and uploads local data", async ({
  page,
}) => {
  let legacy: string | undefined;
  let revision = 0;
  let directory = false;
  const objects = new Map<string, string>();

  await page.route("https://dav.example.test/**", async (route) => {
    const request = route.request();
    const target = new URL(request.url());
    const method = request.method();
    const cors = {
      "access-control-allow-origin": "http://127.0.0.1:4173",
      "access-control-allow-methods":
        "GET, PUT, HEAD, DELETE, MKCOL, PROPFIND, OPTIONS",
      "access-control-allow-headers":
        "authorization, content-type, if-match, if-none-match, depth",
      "access-control-expose-headers": "etag",
    };
    const isObject = target.pathname.includes(".objects/");
    const key = isObject
      ? decodeURIComponent(target.pathname.split("/").at(-1) ?? "")
      : "";

    if (method === "OPTIONS") {
      await route.fulfill({ status: 204, headers: cors, body: "" });
      return;
    }

    if (method === "PROPFIND") {
      if (!directory) {
        await route.fulfill({ status: 404, headers: cors, body: "" });
        return;
      }
      const entries = [...objects.keys()]
        .map(
          (name) =>
            `<d:response><d:href>/${encodeURIComponent(name)}</d:href></d:response>`,
        )
        .join("");
      await route.fulfill({
        status: 207,
        headers: cors,
        body: `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${entries}</d:multistatus>`,
      });
      return;
    }

    if (method === "MKCOL") {
      directory = true;
      await route.fulfill({ status: 201, headers: cors, body: "" });
      return;
    }

    if (isObject) {
      if (method === "GET") {
        const payload = objects.get(key);
        await route.fulfill(
          payload === undefined
            ? { status: 404, headers: cors, body: "" }
            : {
                status: 200,
                headers: { ...cors, etag: `"obj-${objects.size}"` },
                body: payload,
              },
        );
        return;
      }
      if (method === "PUT") {
        objects.set(key, request.postData() ?? "");
        revision += 1;
        await route.fulfill({
          status: 201,
          headers: { ...cors, etag: `"obj-${revision}"` },
        });
        return;
      }
      if (method === "DELETE") {
        objects.delete(key);
        await route.fulfill({ status: 204, headers: cors, body: "" });
        return;
      }
      await route.fulfill({ status: 405, headers: cors, body: "" });
      return;
    }

    if (method === "GET") {
      if (legacy === undefined) {
        await route.fulfill({ status: 404, headers: cors, body: "" });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: { ...cors, etag: `"rev-${revision}"` },
        body: legacy,
      });
      return;
    }

    if (method === "PUT") {
      legacy = request.postData() ?? "";
      revision += 1;
      await route.fulfill({
        status: 201,
        headers: { ...cors, etag: `"rev-${revision}"` },
      });
      return;
    }

    await route.fulfill({ status: 405, headers: cors, body: "" });
  });

  await page.goto(rootUrl);
  await waitForReady(page);
  await openSettings(page);

  await page.locator('input[type="file"]').setInputFiles({
    name: "truelingo-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backupFixture)),
  });
  await expect(
    page.getByRole("status").filter({ hasText: "Backup merged" }),
  ).toBeVisible();

  await page.getByLabel("WebDAV document URL").fill(syncUrl);
  await page.getByLabel("Encryption passphrase").fill("e2e passphrase");
  await page.getByRole("button", { name: "Synchronize now" }).click();

  await expect(
    page.getByRole("status").filter({ hasText: "Synchronized:" }),
  ).toBeVisible();
  await expect(
    page.getByText(/Last successful synchronization:/),
  ).toBeVisible();
  const uploaded = [...objects.values()].join("\n");
  expect(uploaded).not.toBe("");
  expect(uploaded).not.toContain("E2E Sync Set");
  expect(uploaded).not.toContain("e2e passphrase");
});
