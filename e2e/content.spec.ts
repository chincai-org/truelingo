import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";
import { createZip, readZip } from "../src/content/import/zip";

const rootUrl = "http://127.0.0.1:4173/";

const collectionFile = {
  format: "truelingo-collection",
  formatVersion: 1,
  collection: {
    id: "e2e-custom-words",
    languageId: "ja",
    category: "vocabulary",
    name: "E2E Custom Words",
    source: "imported",
    version: "1.0.0",
    license: "CC-BY-4.0",
    attribution: "E2E fixture",
    items: [
      {
        id: "e2e-custom-words:0001",
        languageId: "ja",
        type: "vocabulary",
        collectionId: "e2e-custom-words",
        tags: ["e2e"],
        data: {
          word: "猫",
          reading: "ねこ",
          readings: ["ねこ"],
          meanings: ["cat"],
        },
      },
    ],
  },
};

function wavBytes(): Uint8Array {
  const samples = 8000 * 5;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string): void => {
    for (let index = 0; index < value.length; index += 1) {
      bytes[offset + index] = value.charCodeAt(index);
    }
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, "data");
  view.setUint32(40, samples, true);
  bytes.fill(128, 44);
  return bytes;
}

function packFixture(): Uint8Array {
  const encoder = new TextEncoder();
  const manifest = {
    format: "truelingo-content-pack",
    formatVersion: 1,
    id: "e2e-pack",
    name: "E2E Pack",
    version: "1.0.0",
    license: "CC-BY-SA-4.0",
    attribution: "E2E fixture",
    content: [
      {
        id: "e2e-pack-words",
        type: "vocabulary",
        path: "content/words.json",
      },
    ],
    assets: [{ path: "media/tone.wav", kind: "audio" }],
  };
  const collection = {
    format: "truelingo-collection",
    formatVersion: 1,
    collection: {
      id: "e2e-pack-words",
      languageId: "ja",
      category: "vocabulary",
      name: "E2E Pack Words",
      source: "imported",
      version: "1.0.0",
      items: [
        {
          id: "e2e-pack-words:0001",
          languageId: "ja",
          type: "vocabulary",
          collectionId: "e2e-pack-words",
          tags: ["e2e"],
          media: [
            { path: "media/tone.wav", kind: "audio", mimeType: "audio/wav" },
          ],
          data: {
            word: "犬",
            reading: "いぬ",
            readings: ["いぬ"],
            meanings: ["dog"],
          },
        },
      ],
    },
  };

  return createZip([
    {
      path: "pack.json",
      bytes: encoder.encode(JSON.stringify(manifest)),
    },
    {
      path: "content/words.json",
      bytes: encoder.encode(JSON.stringify(collection)),
    },
    {
      path: "media/tone.wav",
      bytes: wavBytes(),
    },
  ]);
}

async function waitForReady(
  page: import("@playwright/test").Page,
  chooseLanguage = "日本語 (Japanese)",
) {
  await page.waitForFunction(() => window.__TRUELINGO_READY__ === true);
  const chooser = page.getByRole("dialog");
  if (await chooser.isVisible()) {
    await chooser.getByRole("button", { name: chooseLanguage }).click();
  }
}

async function openLibrary(page: import("@playwright/test").Page) {
  await page.getByRole("link", { name: "Library" }).click();
  await expect(
    page.getByRole("heading", { name: "Content library" }),
  ).toBeVisible();
}

test("imports a JSON collection, persists it, and exports it", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);
  await openLibrary(page);

  await page.locator('input[type="file"]').setInputFiles({
    name: "e2e-collection.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(collectionFile)),
  });
  await expect(
    page.getByRole("heading", { name: "Review import" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Install content" }).click();
  await expect(page.getByText(/installed 1 collection/).first()).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "E2E Custom Words" }),
  ).toBeVisible();

  await page.reload();
  await waitForReady(page);
  await openLibrary(page);
  await expect(
    page.getByRole("heading", { name: "E2E Custom Words" }),
  ).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  const download = await downloadPromise;
  const path = await download.path();
  if (path === null) {
    throw new Error("The collection export did not produce a local file.");
  }
  const exported = JSON.parse(await readFile(path, "utf8")) as {
    readonly format: string;
    readonly collection: { readonly id: string };
  };
  expect(exported.format).toBe("truelingo-collection");
  expect(exported.collection.id).toBe("e2e-custom-words");

  await page.locator('input[type="file"]').setInputFiles({
    name: "e2e-collection-duplicate.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        ...collectionFile,
        collection: { ...collectionFile.collection, name: "Duplicate name" },
      }),
    ),
  });
  await page.getByRole("button", { name: "Install content" }).click();
  await expect(page.getByText(/skipped 1/).first()).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "E2E Custom Words" }),
  ).toBeVisible();
});

test("standalone build imports a JSON collection from file://", async ({
  page,
}) => {
  const standaloneUrl = pathToFileURL(
    resolve(process.cwd(), "standalone/index.html"),
  ).href;

  await page.goto(standaloneUrl);
  await waitForReady(page);
  await openLibrary(page);

  await page.locator('input[type="file"]').setInputFiles({
    name: "e2e-standalone.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(collectionFile)),
  });
  await page.getByRole("button", { name: "Install content" }).click();
  await expect(
    page.getByRole("heading", { name: "E2E Custom Words" }),
  ).toBeVisible();

  await page.reload();
  await waitForReady(page);
  await openLibrary(page);
  await expect(
    page.getByRole("heading", { name: "E2E Custom Words" }),
  ).toBeVisible();
});

test("resolves imported audio from IndexedDB offline and changes playback speed", async ({
  page,
  context,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);
  await openLibrary(page);
  await page.locator('input[type="file"]').setInputFiles({
    name: "e2e-audio-pack.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(packFixture()),
  });
  await expect(
    page.getByRole("heading", { name: "Review import" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Install content" }).click();
  await expect(page.getByText(/installed 1 collection/).first()).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(
    page.getByRole("heading", { name: "Runtime information" }),
  ).toBeVisible();
  await expect(
    page.locator('[data-status-field="offline-state"]').first(),
  ).toHaveText("Ready", { timeout: 20_000 });
  await context.setOffline(true);
  await page.reload();
  await waitForReady(page);
  await page.goto(`${rootUrl}#/library/e2e-pack-words`);
  await page.getByRole("link", { name: "犬" }).click();
  await expect(page.getByRole("heading", { name: "犬" }).first()).toBeVisible();
  const audio = page.locator('audio[aria-label="Reference pronunciation"]');
  await expect(audio).toBeVisible();
  const src = await audio.getAttribute("src");
  expect(src?.startsWith("blob:")).toBe(true);

  await page
    .getByLabel("Reference pronunciation playback speed")
    .selectOption("1.5");
  expect(
    await audio.evaluate(
      (element) => (element as HTMLAudioElement).playbackRate,
    ),
  ).toBe(1.5);

  await page.evaluate(() => {
    const element = document.querySelector<HTMLAudioElement>(
      'audio[aria-label="Reference pronunciation"]',
    );
    (
      window as unknown as { __audioUnderTest?: HTMLAudioElement }
    ).__audioUnderTest = element ?? undefined;
  });
  await page.getByRole("button", { name: "Replay" }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          !(window as unknown as { __audioUnderTest?: HTMLAudioElement })
            .__audioUnderTest?.paused,
      ),
    )
    .toBe(true);
  await page.getByRole("link", { name: "Library" }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { __audioUnderTest?: HTMLAudioElement })
            .__audioUnderTest?.paused,
      ),
    )
    .toBe(true);
  await context.setOffline(false);
});

test("reports a referenced media asset that is no longer stored", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);
  await openLibrary(page);
  await page.locator('input[type="file"]').setInputFiles({
    name: "e2e-missing-media-pack.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(packFixture()),
  });
  await expect(
    page.getByRole("heading", { name: "Review import" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Install content" }).click();
  await expect(page.getByText(/installed 1 collection/).first()).toBeVisible();

  // Simulate a browser that lost its stored media, for example after clearing
  // site data while keeping installed collections and progress.
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("truelingo");
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction("mediaAssets", "readwrite");
        transaction.objectStore("mediaAssets").clear();
        transaction.oncomplete = () => {
          database.close();
          resolve();
        };
        transaction.onerror = () => reject(transaction.error);
      };
      request.onerror = () => reject(request.error);
    });
  });

  await page.reload();
  await waitForReady(page);
  await page.goto(`${rootUrl}#/library/e2e-pack-words`);
  await page.getByRole("link", { name: "犬" }).click();
  const audio = page.locator('audio[aria-label="Reference pronunciation"]');
  await expect(audio).toBeVisible();
  expect(await audio.getAttribute("src")).not.toMatch(/^blob:/);

  await audio.evaluate((element) =>
    (element as HTMLAudioElement).play().catch(() => undefined),
  );
  await expect(page.locator(".audio-player__error")).toHaveText(
    "This audio could not be played on this device.",
    { timeout: 10_000 },
  );
});

test("dictionary search opens kanji references with stroke order", async ({
  page,
}) => {
  await page.goto(`${rootUrl}#/dictionary`);
  await waitForReady(page);
  await expect(
    page.getByRole("heading", { name: "Local dictionary" }),
  ).toBeVisible();
  await page.locator("#dictionary-query").fill("station");
  await page.locator("#dictionary-category").selectOption("kanji");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("link", { name: "駅" })).toBeVisible();
  await page.getByRole("link", { name: "駅" }).click();
  await expect(
    page.getByRole("heading", { name: "Kanji details" }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: /Stroke order for 駅/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Writing practice" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shadowing" })).toBeVisible();

  const canvas = page.locator(".writing-practice__canvas");
  await canvas.scrollIntoViewIfNeeded();
  const guide = page.locator(".writing-practice__guide");
  const guideOpacity = () =>
    guide.evaluate((img) => getComputedStyle(img).opacity);
  const showGuide = page.getByLabel("Show guide");
  await expect(showGuide).toBeChecked();
  await expect.poll(guideOpacity).not.toBe("0");
  await showGuide.uncheck();
  await expect.poll(guideOpacity).toBe("0");
  await showGuide.check();
  await expect.poll(guideOpacity).not.toBe("0");

  const box = await canvas.boundingBox();
  if (box === null) {
    throw new Error("Writing canvas has no layout box.");
  }
  await page.mouse.move(box.x + box.width / 3, box.y + box.height / 3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.up();
  await expect(canvas).toHaveAttribute("data-ink", "true");
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(canvas).not.toHaveAttribute("data-ink", "true");
});

test("dictionary pronounces words that have a reading", async ({ page }) => {
  await page.goto(
    `${rootUrl}#/dictionary?q=${encodeURIComponent("学生")}&category=vocabulary`,
  );
  await waitForReady(page);

  const play = page
    .getByRole("button", { name: "Play pronunciation for 学生" })
    .first();
  await expect(play).toBeVisible();
  await play.click();
  await expect(page.locator(".app-notice")).toBeHidden();

  await page.goto(
    `${rootUrl}#/dictionary?q=${encodeURIComponent("N は N です")}&category=grammar`,
  );
  await waitForReady(page);
  const grammar = page.locator(".reference-result").first();
  await expect(grammar).toBeVisible();
  await expect(
    grammar.getByRole("button", { name: /Play pronunciation/ }),
  ).toHaveCount(0);
});

test("dictionary pronunciation errors show a dismissible notice", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, "WebAssembly", {
      value: undefined,
      configurable: true,
    });
  });
  await page.goto(
    `${rootUrl}#/dictionary?q=${encodeURIComponent("学生")}&category=vocabulary`,
  );
  await waitForReady(page);
  await page.evaluate(() => {
    Object.defineProperty(speechSynthesis, "getVoices", {
      value: () => [],
    });
  });

  const play = page
    .getByRole("button", { name: "Play pronunciation for 学生" })
    .first();
  await play.click();
  const notice = page.locator(".app-notice");
  await expect(notice).toBeVisible({ timeout: 10_000 });
  await expect(notice).toContainText(/No system speech voices are installed/);
  await notice.getByRole("button", { name: "Dismiss notification" }).click();
  await expect(notice).toBeHidden();
  await expect(play).toBeFocused();
});

test("kana vowel details offer offline pronunciation", async ({ page }) => {
  const itemId = encodeURIComponent("ja:kana:hiragana:vowel:0001");
  await page.goto(`${rootUrl}#/library/ja-kana-hiragana-vowels/item/${itemId}`);

  await waitForReady(page);
  await expect(page.getByRole("heading", { name: "あ" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shadowing" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Play pronunciation" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Writing practice" }),
  ).toHaveCount(0);
});

test("basic kana is spoken by the offline eSpeak NG engine", async ({
  page,
}) => {
  const itemId = encodeURIComponent("ja:kana:hiragana:basic:0001");
  await page.goto(`${rootUrl}#/library/ja-kana-hiragana/item/${itemId}`);

  await waitForReady(page);
  const play = page.getByRole("button", { name: "Play pronunciation" });
  await expect(play).toBeVisible();

  const engineLoaded = page.waitForResponse(
    (response) =>
      response.url().includes("espeak-ng") &&
      response.url().endsWith(".wasm") &&
      response.status() === 200,
  );
  await play.click();
  await engineLoaded;

  const status = page.locator(".shadowing").getByRole("status");
  await expect(status).toContainText("eSpeak NG", { timeout: 15_000 });
  await expect(status).toContainText("Pronunciation finished", {
    timeout: 20_000,
  });
  await expect(page.locator(".shadowing [role='alert']")).toBeHidden();
});

test("Russian words are spoken by the bundled offline voice", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page, "Русский (Russian)");
  const itemId = encodeURIComponent("ru:vocabulary:core:0001");
  await page.goto(`${rootUrl}#/library/ru-vocabulary-core/item/${itemId}`);

  const play = page.getByRole("button", { name: "Play pronunciation" });
  await expect(play).toBeVisible();
  const dictionaryLoaded = page.waitForResponse(
    (response) =>
      response.url().endsWith("ru_dict.gz") && response.status() === 200,
  );
  await play.click();
  await dictionaryLoaded;

  const status = page.locator(".shadowing").getByRole("status");
  await expect(status).toContainText("eSpeak NG", { timeout: 15_000 });
  await expect(status).toContainText("Pronunciation finished", {
    timeout: 20_000,
  });
  await expect(page.locator(".shadowing [role='alert']")).toBeHidden();
});

test("item details use the item language when another language is active", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page, "Русский (Russian)");
  // Wait for the async preference write before reloading.
  const picker = page.getByRole("combobox", { name: "Active language" });
  await expect(picker).toHaveValue("ru");
  // Reload so the Russian choice is restored before boot and Japanese content
  // is not already preloaded from the first-run default.
  await page.reload();
  await waitForReady(page);
  await expect(picker).toHaveValue("ru");
  const itemId = encodeURIComponent("ja:sentence:foundation:0004");
  await page.goto(`${rootUrl}#/library/ja-sentences-foundation/item/${itemId}`);

  const passage = page.locator(".detail-passage");
  await expect(passage.locator("ruby")).not.toHaveCount(0);
  await expect(passage).not.toContainText("水[みず]");
  await expect(
    page.getByRole("heading", { name: "Related items" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "N を V" })).toBeVisible();
});

test("collection items use the item language when another language is active", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);
  await openLibrary(page);

  const dashed = {
    ...collectionFile,
    collection: {
      ...collectionFile.collection,
      items: [
        {
          ...collectionFile.collection.items[0],
          data: {
            word: "猫",
            reading: "ね-こ",
            readings: ["ね-こ"],
            meanings: ["cat"],
          },
        },
      ],
    },
  };
  await page.locator('input[type="file"]').setInputFiles({
    name: "e2e-dashed.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(dashed)),
  });
  await page.getByRole("button", { name: "Install content" }).click();
  await expect(
    page.getByRole("heading", { name: "E2E Custom Words" }),
  ).toBeVisible();

  await page
    .getByRole("combobox", { name: "Active language" })
    .selectOption("ru");
  await page.goto(`${rootUrl}#/library/e2e-custom-words`);

  const secondary = page.locator(".item-list__secondary");
  // Russian display rules do not strip Japanese reading separators.
  await expect(secondary).toHaveText("ねこ · cat");
});

test("library collection items offer on-device pronunciation", async ({
  page,
}) => {
  await page.goto(`${rootUrl}#/library/ja-kana-hiragana-vowels`);
  await waitForReady(page);

  const play = page.getByRole("button", {
    name: "Play pronunciation for あ",
  });
  await expect(play).toBeVisible();
  const engineLoaded = page.waitForResponse(
    (response) =>
      response.url().includes("espeak-ng") &&
      response.url().endsWith(".wasm") &&
      response.status() === 200,
  );
  await play.click();
  await engineLoaded;
  await expect(play).toBeEnabled({ timeout: 20_000 });
  await expect(page.locator(".app-notice")).toBeHidden();
});

test("kanji details are spoken from a kana reading", async ({ page }) => {
  const itemId = encodeURIComponent("ja:kanji:foundation:0001");
  await page.goto(`${rootUrl}#/library/ja-kanji-foundation/item/${itemId}`);

  await waitForReady(page);
  const play = page.getByRole("button", { name: "Play pronunciation" });
  await expect(play).toBeVisible();
  await expect(page.locator(".shadowing")).toContainText("Plays: えき");
  await play.click();

  const status = page.locator(".shadowing").getByRole("status");
  await expect(status).toContainText("eSpeak NG", { timeout: 15_000 });
  await expect(status).toContainText("Pronunciation finished", {
    timeout: 20_000,
  });
  await expect(page.locator(".shadowing [role='alert']")).toBeHidden();
});

test("pronunciation explains when no audio source can run", async ({
  page,
}) => {
  // A browser without WebAssembly, such as the standalone build opened over
  // file://, cannot run the offline engine; with no device voices either there
  // is nothing left to play.
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, "WebAssembly", {
      value: undefined,
      configurable: true,
    });
  });
  const itemId = encodeURIComponent("ja:kanji:foundation:0001");
  await page.goto(`${rootUrl}#/library/ja-kanji-foundation/item/${itemId}`);
  await waitForReady(page);
  await page.evaluate(() => {
    Object.defineProperty(speechSynthesis, "getVoices", {
      value: () => [],
    });
  });

  await page.getByRole("button", { name: "Play pronunciation" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    /No system speech voices are installed/,
    { timeout: 10_000 },
  );
});

test("imports, persists, and exports a ZIP content pack", async ({ page }) => {
  await page.goto(rootUrl);
  await waitForReady(page);
  await openLibrary(page);

  await page.locator('input[type="file"]').setInputFiles({
    name: "e2e-pack.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(packFixture()),
  });
  await expect(
    page.getByRole("heading", { name: "Review import" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Install content" }).click();
  await expect(page.getByText(/installed 1 collection/).first()).toBeVisible();
  await expect(page.getByText("E2E Pack", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "E2E Pack Words" }),
  ).toBeVisible();

  await page.reload();
  await waitForReady(page);
  await openLibrary(page);
  await expect(page.getByRole("heading", { name: "E2E Pack" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "E2E Pack Words" }),
  ).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export ZIP" }).click();
  const download = await downloadPromise;
  const path = await download.path();
  if (path === null) {
    throw new Error("The pack export did not produce a local file.");
  }
  const zip = await readZip(new Uint8Array(await readFile(path)));
  const manifest = JSON.parse(
    new TextDecoder().decode(zip.get("pack.json")),
  ) as { readonly id: string };
  expect(manifest.id).toBe("e2e-pack");
});

test("chooses Russian on first run and switches language content", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page, "Русский (Russian)");

  const chooser = page.getByRole("dialog");
  await expect(chooser).toBeHidden();
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await expect(
    page.getByRole("heading", { name: "Build a better Russian habit." }),
  ).toBeVisible();
  await expect(
    page.getByRole("article", { name: "Russian word of the day" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Everyday Japanese" }),
  ).toHaveCount(0);
  await expect(page.getByText("Kanji of the day")).toHaveCount(0);
  await expect(
    page.getByRole("combobox", { name: "Active language" }),
  ).toHaveValue("ru");
  await expect(
    page.getByRole("heading", { name: "CEFR vocabulary decks" }),
  ).toBeVisible();
  for (const level of ["A1", "A2", "B1", "B2", "C1", "C2"]) {
    await expect(
      page.getByRole("link", { name: new RegExp(`^${level} `) }),
    ).toBeVisible();
  }

  await page.getByRole("link", { name: "Library" }).click();
  await expect(
    page.getByRole("heading", { name: "Russian Core Vocabulary" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Russian Grammar" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Russian Sentences" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Russian Reading" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Russian A1 Vocabulary" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Russian C2 Vocabulary" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "JLPT N5 Reading Quiz" }),
  ).toHaveCount(0);

  await page.getByRole("link", { name: "Learn" }).click();
  await expect(
    page.getByRole("heading", { name: "Cyrillic Starter" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Everyday Russian" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Russian Grammar Foundations" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Russian Cases in Use" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Russian Conversation" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Russian Reading" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Courses" }).getByRole("article"),
  ).toHaveCount(7);
  await expect(
    page
      .getByRole("article")
      .filter({ has: page.getByRole("heading", { name: "Cyrillic Starter" }) })
      .getByText("0 of 5 lessons complete"),
  ).toBeVisible();

  await page.reload();
  await waitForReady(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("combobox", { name: "Active language" }),
  ).toHaveValue("ru");

  // Switching language keeps the current route and re-renders it.
  await page
    .getByRole("combobox", { name: "Active language" })
    .selectOption("ja");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(
    page.getByRole("heading", { name: "Everyday Japanese" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Everyday Russian" }),
  ).toHaveCount(0);

  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(
    page.getByRole("heading", { name: "Build a better Japanese habit." }),
  ).toBeVisible();
  await expect(
    page.getByRole("article", { name: "Kanji of the day" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Library" }).click();
  await expect(
    page.getByRole("heading", { name: "JLPT N5 Reading Quiz" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Russian Core Vocabulary" }),
  ).toHaveCount(0);
});
