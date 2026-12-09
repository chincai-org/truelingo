import { expect, test } from "@playwright/test";

const rootUrl = "http://127.0.0.1:4173/";

const KANA_ROMAJI: Readonly<Record<string, string>> = {
  あ: "a",
  い: "i",
  う: "u",
  え: "e",
  お: "o",
};

async function waitForReady(page: import("@playwright/test").Page) {
  await page.waitForFunction(() => window.__TRUELINGO_READY__ === true);
  const chooser = page.getByRole("dialog");
  if (await chooser.isVisible()) {
    await chooser.getByRole("button", { name: "日本語 (Japanese)" }).click();
  }
}

async function enterKanaAnswer(page: import("@playwright/test").Page) {
  const prompt = (
    await page.locator(".drill-card__prompt").textContent()
  )?.trim();
  const romaji = prompt === undefined ? undefined : KANA_ROMAJI[prompt];
  if (romaji === undefined) {
    throw new Error(`No romaji mapping for prompt "${prompt ?? ""}".`);
  }
  await page.locator("#study-answer").pressSequentially(romaji);
}

async function answerKanaCard(page: import("@playwright/test").Page) {
  await enterKanaAnswer(page);
  await expect(page.locator(".drill-feedback")).toHaveText("Correct");
}

test("course lessons complete separately from SRS progress and persist", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);

  await page.getByRole("link", { name: "Learn", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Structured courses" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Course overview" }).first().click();

  await expect(
    page.getByRole("heading", { name: "Course overview" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Start first lesson" }).click();

  await expect(
    page.getByRole("heading", { name: "Guided practice" }),
  ).toBeVisible();
  await expect(
    page.getByText("Hiragana vowels", { exact: true }),
  ).toBeVisible();

  for (let index = 0; index < 5; index += 1) {
    await answerKanaCard(page);
    await page.getByRole("button", { name: "Next card" }).click();
  }

  await expect(
    page.getByText("Lesson complete", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Lesson completion saved on this device."),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Next: The k row/ }),
  ).toBeVisible();

  await page.getByRole("link", { name: "← Course overview" }).first().click();
  await expect(page.getByText("1 of 5 lessons complete")).toBeVisible();
  await expect(page.locator(".status-pill--complete")).toHaveCount(1);

  await page.reload();
  await waitForReady(page);
  await expect(page.getByText("1 of 5 lessons complete")).toBeVisible();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Course progression" }),
  ).toBeVisible();
  await expect(page.getByText("1 of 5 lessons complete").first()).toBeVisible();
  await page.goto(`${rootUrl}#/study`);
  await expect(
    page.getByRole("heading", { name: "Study sets", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("No study sets yet")).toBeVisible();
  const progressCount = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("truelingo");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const count = await new Promise<number>((resolve, reject) => {
      const request = database
        .transaction("progress")
        .objectStore("progress")
        .count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return count;
  });
  expect(progressCount).toBe(0);
});

test("dashboard and progress views use saved review records", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);

  await page.getByRole("link", { name: "Study", exact: true }).click();
  await page.getByRole("link", { name: "New study set", exact: true }).click();
  await page.locator("#study-set-name").fill("Statistics set");
  await page.getByRole("checkbox", { name: /Hiragana Vowels/ }).check();
  await page.getByRole("button", { name: "Create study set" }).click();
  await page.getByRole("link", { name: "Start session" }).click();
  await enterKanaAnswer(page);
  await expect(
    page
      .locator(".study-stat")
      .filter({ hasText: "cards seen" })
      .locator("strong"),
  ).toHaveText("1 / 5");

  await page.getByRole("link", { name: "Progress", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Learning statistics" }),
  ).toBeVisible();
  await expect(
    page
      .locator(".metric")
      .filter({ hasText: "Total reviews" })
      .locator(".metric__value"),
  ).toHaveText("1");
  await expect(
    page
      .locator(".metric")
      .filter({ hasText: "Accuracy" })
      .locator(".metric__value"),
  ).toHaveText("100%");
  await expect(
    page
      .locator(".metric")
      .filter({ hasText: "Items seen" })
      .locator(".metric__value"),
  ).toHaveText(/^1 \/ \d+$/);

  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /Japanese habit/i }),
  ).toBeVisible();
  await expect(
    page
      .locator(".metric")
      .filter({ hasText: "Total reviews" })
      .locator(".metric__value"),
  ).toHaveText("1");
  await expect(
    page.getByRole("link", { name: "Statistics set" }),
  ).toBeVisible();
  await expect(page.locator(".activity-list__item")).toHaveCount(7);
});

test("a failed review save keeps the card and retries before advancing", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const originalPut = IDBObjectStore.prototype.put;
    const state = { failNext: false };
    Object.defineProperty(window, "__failNextProgressPut", {
      get: () => state.failNext,
      set: (value: boolean) => {
        state.failNext = value;
      },
    });
    IDBObjectStore.prototype.put = function (
      this: IDBObjectStore,
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (state.failNext && this.name === "progress") {
        state.failNext = false;
        throw new DOMException("Simulated write failure.", "UnknownError");
      }
      return originalPut.apply(this, args);
    };
  });

  await page.goto(rootUrl);
  await waitForReady(page);

  await page.getByRole("link", { name: "Study", exact: true }).click();
  await page.getByRole("link", { name: "New study set", exact: true }).click();
  await page.locator("#study-set-name").fill("Retry save");
  await page.getByRole("checkbox", { name: /Hiragana Vowels/ }).check();
  await page.getByRole("button", { name: "Create study set" }).click();
  await page.getByRole("link", { name: "Start session" }).click();

  const firstPrompt = await page.locator(".drill-card__prompt").textContent();
  await page.evaluate(() => {
    (
      window as unknown as { __failNextProgressPut: boolean }
    ).__failNextProgressPut = true;
  });
  await answerKanaCard(page);

  const saveError = page.locator(".drill-card .form-error");
  await expect(saveError).toBeVisible();
  await expect(saveError).toContainText("Your answer was not saved");
  const retry = page.getByRole("button", { name: "Retry saving" });
  await expect(retry).toBeVisible();
  await expect(page.locator(".drill-card__prompt")).toHaveText(
    firstPrompt ?? "",
  );

  await retry.click();
  await expect(saveError).toBeHidden();
  await expect(page.locator(".drill-card__prompt")).not.toHaveText(
    firstPrompt ?? "",
  );
});
