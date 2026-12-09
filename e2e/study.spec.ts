import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

const rootUrl = "http://127.0.0.1:4173/";

interface LegacyCard {
  readonly question: string;
  readonly answer: readonly string[];
}

async function waitForReady(page: import("@playwright/test").Page) {
  await page.waitForFunction(() => window.__TRUELINGO_READY__ === true);
  const chooser = page.getByRole("dialog");
  if (await chooser.isVisible()) {
    await chooser.getByRole("button", { name: "日本語 (Japanese)" }).click();
  }
}

async function n5Readings(): Promise<ReadonlyMap<string, readonly string[]>> {
  const text = await readFile(
    resolve(process.cwd(), "src/content/builtin/jlpt/n5.json"),
    "utf8",
  );
  const deck = JSON.parse(text) as { cards: LegacyCard[] };
  return new Map(deck.cards.map((card) => [card.question, card.answer]));
}

const KANA_ROMAJI: Readonly<Record<string, string>> = {
  あ: "a",
  い: "i",
  う: "u",
  え: "e",
  お: "o",
};

test("romaji input converts to kana and auto-submits", async ({ page }) => {
  await page.goto(rootUrl);
  await waitForReady(page);

  await page.getByRole("link", { name: "Study", exact: true }).click();
  await page.getByRole("link", { name: "New study set", exact: true }).click();
  await page.locator("#study-set-name").fill("Kana typing");
  await page.getByRole("checkbox", { name: /Hiragana Vowels/ }).check();
  await page
    .getByRole("checkbox", { name: /Show definition after a correct answer/ })
    .check();
  await page.getByRole("button", { name: "Create study set" }).click();

  await expect(
    page.getByRole("heading", { name: "Kana typing", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Start session" }).click();

  const prompt = (
    await page.locator(".drill-card__prompt").textContent()
  )?.trim();
  const romaji = prompt === undefined ? undefined : KANA_ROMAJI[prompt];
  if (romaji === undefined) {
    throw new Error(`No romaji mapping for prompt "${prompt ?? ""}".`);
  }

  const answer = page.locator("#study-answer");
  await answer.pressSequentially(romaji);
  await expect(answer).toHaveValue(prompt ?? "");
  await expect(page.locator(".drill-feedback")).toHaveText("Correct");
  await expect(
    page.locator(".reading-chips").getByText(romaji, { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator(".study-stat")
      .filter({ hasText: "overall accuracy" })
      .locator("strong"),
  ).toHaveText("100%");

  await page.getByRole("link", { name: /Back to study set/ }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Kana typing", exact: true }),
  ).toBeVisible();
});

test("typing nn renders ん and keeps んな typable", async ({ page }) => {
  await page.goto(rootUrl);
  await waitForReady(page);

  await page.getByRole("link", { name: "Study", exact: true }).click();
  await page.getByRole("link", { name: "New study set", exact: true }).click();
  await page.locator("#study-set-name").fill("Syllabic n typing");
  await page.getByRole("checkbox", { name: /Hiragana Vowels/ }).check();
  await page.getByRole("button", { name: "Create study set" }).click();
  await page.getByRole("link", { name: "Start session" }).click();

  const answer = page.locator("#study-answer");
  await answer.pressSequentially("nn");
  await expect(answer).toHaveValue("ん");

  await answer.pressSequentially("a");
  await expect(answer).toHaveValue("んな");
});

test("correct feedback is visible on the default auto-advance path", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);

  await page.getByRole("link", { name: "Study", exact: true }).click();
  await page.getByRole("link", { name: "New study set", exact: true }).click();
  await page.locator("#study-set-name").fill("Correct feedback");
  await page.getByRole("checkbox", { name: /Hiragana Vowels/ }).check();
  await page.getByRole("button", { name: "Create study set" }).click();
  await page.getByRole("link", { name: "Start session" }).click();

  const prompt = (
    await page.locator(".drill-card__prompt").textContent()
  )?.trim();
  const romaji = prompt === undefined ? undefined : KANA_ROMAJI[prompt];
  if (romaji === undefined) {
    throw new Error(`No romaji mapping for prompt "${prompt ?? ""}".`);
  }

  const feedback = await page.evaluate((value) => {
    const input = document.querySelector<HTMLInputElement>("#study-answer");
    if (input === null) {
      throw new Error("Study answer input not found.");
    }
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));

    const status = document.querySelector<HTMLElement>(".drill-feedback");
    return {
      hidden: status?.hidden,
      text: status?.textContent,
      tone: status?.dataset.tone,
    };
  }, romaji);

  expect(feedback).toEqual({
    hidden: false,
    text: "Correct",
    tone: "correct",
  });
});

test("session continues with the prefetched next batch", async ({ page }) => {
  await page.goto(rootUrl);
  await waitForReady(page);

  await page.getByRole("link", { name: "Study", exact: true }).click();
  await page.getByRole("link", { name: "New study set", exact: true }).click();
  await page.locator("#study-set-name").fill("Batch continuation");
  await page.getByRole("checkbox", { name: /JLPT N5 Reading Quiz/ }).check();
  await page.getByRole("button", { name: "Create study set" }).click();
  await page.getByRole("link", { name: "Start session" }).click();

  const counter = page.locator(".drill-card__count");
  for (let index = 0; index < 10; index += 1) {
    await expect(counter).toHaveText(
      `Card ${String(index + 1).padStart(2, "0")} of 10`,
    );
    await page.getByRole("button", { name: "Reveal answer" }).click();
    const next = page.getByRole("button", { name: "Next card" });
    await expect(next).toBeEnabled();
    await next.click();
  }

  await expect(counter).toHaveText("Card 01 of 10");
  await expect(
    page
      .locator(".study-stat")
      .filter({ hasText: "cards seen" })
      .locator("strong"),
  ).toHaveText("10 / 218");
});

test("study sets can be created, drilled, edited, and deleted", async ({
  page,
}) => {
  const readings = await n5Readings();

  await page.goto(rootUrl);
  await waitForReady(page);

  await page.getByRole("link", { name: "Study", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Study sets", exact: true }),
  ).toBeVisible();

  await page.getByRole("link", { name: "New study set", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Build your practice" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Create study set" }).click();
  await expect(page.getByText("Enter a study set name.")).toBeVisible();

  await page.locator("#study-set-name").fill("E2E N5");
  await page.getByRole("button", { name: "Create study set" }).click();
  await expect(
    page.getByText("Choose at least one content collection."),
  ).toBeVisible();

  await page.getByRole("checkbox", { name: /JLPT N5 Reading Quiz/ }).check();
  await page
    .getByRole("checkbox", {
      name: /Show definition after a correct answer/,
    })
    .check();
  await page.getByRole("button", { name: "Create study set" }).click();

  await expect(
    page.getByRole("heading", { name: "E2E N5", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("JLPT N5 Reading Quiz")).toBeVisible();

  await page.getByRole("link", { name: "Start session" }).click();
  const answer = page.locator("#study-answer");
  await expect(answer).toBeVisible();

  const prompt = (
    await page.locator(".drill-card__prompt").textContent()
  )?.trim();
  const accepted = prompt === undefined ? undefined : readings.get(prompt);
  if (accepted === undefined || accepted[0] === undefined) {
    throw new Error(`No N5 reading found for prompt "${prompt ?? ""}".`);
  }

  await answer.fill(accepted[0]);
  await expect(page.locator(".drill-feedback")).toHaveText("Correct");
  await expect(
    page.locator(".reading-chips").getByText(accepted[0], { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Next card" }).click();
  await expect(answer).toBeVisible();

  await page.getByRole("button", { name: "Reveal answer" }).click();
  await expect(page.locator(".drill-feedback")).toContainText("Not quite");
  await expect(
    page
      .locator(".study-stat")
      .filter({ hasText: "review pile" })
      .locator("strong"),
  ).toHaveText("1");

  await expect(page.getByRole("button", { name: "Next card" })).toBeEnabled();
  await page.keyboard.press("Enter");
  await expect(answer).toBeVisible();
  await page.getByRole("link", { name: /Back to study set/ }).click();

  await expect(
    page.getByRole("heading", { name: "E2E N5", exact: true }),
  ).toBeVisible();
  const seen = page
    .locator(".study-stat")
    .filter({ hasText: "cards seen" })
    .locator("strong");
  await expect(seen).toHaveText("2 / 218");

  await page.reload();
  await waitForReady(page);
  await expect(
    page.getByRole("heading", { name: "E2E N5", exact: true }),
  ).toBeVisible();
  await expect(seen).toHaveText("2 / 218");

  await page.getByRole("button", { name: "Reset progress" }).click();
  const resetDialog = page
    .getByRole("dialog")
    .filter({ hasText: "Reset progress?" });
  await expect(resetDialog).toBeVisible();
  await resetDialog.getByRole("button", { name: "Reset progress" }).click();
  await expect(page.getByText("Progress reset.")).toBeVisible();
  await expect(seen).toHaveText("0 / 218");

  await page.getByRole("link", { name: "Edit settings" }).click();
  await expect(
    page.getByRole("heading", { name: "Tune your practice" }),
  ).toBeVisible();
  await page.locator("#study-set-name").fill("E2E N5 renamed");
  await page.getByRole("checkbox", { name: /JLPT N4 Reading Quiz/ }).check();
  await page.getByRole("button", { name: "Save settings" }).click();

  await expect(
    page.getByRole("heading", { name: "E2E N5 renamed", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/JLPT N4 Reading Quiz/)).toBeVisible();

  await page.getByRole("link", { name: "Edit settings" }).click();
  await page.getByRole("radio", { name: /Fixed behavior/ }).check();
  await expect(page.locator(".behavior-grid")).toBeVisible();
  await expect(page.locator("#wrong-retry")).toBeHidden();
  await page.locator("#wrong-behavior").selectOption("constant");
  await expect(page.locator("#wrong-delay")).toBeVisible();
  await page.locator("#wrong-delay").fill("25");
  await page.getByRole("button", { name: "Save settings" }).click();

  await expect(
    page.getByRole("heading", { name: "E2E N5 renamed", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Edit settings" }).click();
  await expect(
    page.getByRole("radio", { name: /Fixed behavior/ }),
  ).toBeChecked();
  await expect(page.locator("#wrong-behavior")).toHaveValue("constant");
  await expect(page.locator("#wrong-delay")).toHaveValue("25");
  await expect(page.locator("#wrong-retry")).toBeHidden();
  await page.getByRole("link", { name: "Back to study set" }).click();

  await expect(
    page.getByRole("heading", { name: "E2E N5 renamed", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Delete study set" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Delete study set" }).click();

  await expect(
    page.getByRole("heading", { name: "Study sets", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "No study sets yet" }),
  ).toBeVisible();
});

test("multiple choice exercises render and evaluate answers", async ({
  page,
}) => {
  const readings = await n5Readings();

  await page.goto(rootUrl);
  await waitForReady(page);

  await page.getByRole("link", { name: "Study", exact: true }).click();
  await page.getByRole("link", { name: "New study set", exact: true }).click();
  await page.locator("#study-set-name").fill("Choice drill");
  await page.getByRole("checkbox", { name: /JLPT N5 Reading Quiz/ }).check();
  await page.getByLabel("Exercise type").selectOption("multiple-choice");
  await page
    .getByRole("checkbox", { name: /Show definition after a correct answer/ })
    .check();
  await page.getByRole("button", { name: "Create study set" }).click();
  await page.getByRole("link", { name: "Start session" }).click();

  const prompt = (
    await page.locator(".drill-card__prompt").textContent()
  )?.trim();
  const accepted = prompt === undefined ? undefined : readings.get(prompt);
  if (accepted === undefined || accepted[0] === undefined) {
    throw new Error(`No N5 reading found for prompt "${prompt ?? ""}".`);
  }

  await expect(page.locator(".choice-option")).toHaveCount(4);
  await page.getByRole("radio", { name: accepted[0], exact: true }).check();
  await page.getByRole("button", { name: "Submit answer" }).click();

  await expect(page.locator(".drill-feedback")).toHaveText("Correct");
  await expect(
    page.locator(".reading-chips").getByText(accepted[0], { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Next card" })).toBeEnabled();
});

test("flashcard exercises reveal and self-grade", async ({ page }) => {
  await page.goto(rootUrl);
  await waitForReady(page);

  await page.getByRole("link", { name: "Study", exact: true }).click();
  await page.getByRole("link", { name: "New study set", exact: true }).click();
  await page.locator("#study-set-name").fill("Flashcard drill");
  await page.getByRole("checkbox", { name: /Hiragana Vowels/ }).check();
  await page.getByLabel("Exercise type").selectOption("flashcard");
  await page
    .getByRole("checkbox", { name: /Show definition after a correct answer/ })
    .check();
  await page.getByRole("button", { name: "Create study set" }).click();
  await page.getByRole("link", { name: "Start session" }).click();

  const prompt = (
    await page.locator(".drill-card__prompt").textContent()
  )?.trim();
  const romaji = prompt === undefined ? undefined : KANA_ROMAJI[prompt];
  if (romaji === undefined) {
    throw new Error(`No romaji mapping for prompt "${prompt ?? ""}".`);
  }

  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(
    page.locator(".reading-chips").getByText(romaji, { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "I knew it" }).click();

  await expect(page.locator(".drill-feedback")).toHaveText("Correct");
  await expect(page.getByRole("button", { name: "Next card" })).toBeEnabled();
  await page.getByRole("button", { name: "Next card" }).click();
  await expect(page.locator(".drill-card__prompt")).not.toHaveText(
    prompt ?? "",
  );
});

test("matching exercises render selects and evaluate every pair", async ({
  page,
}) => {
  await page.goto(rootUrl);
  await waitForReady(page);

  await page.getByRole("link", { name: "Study", exact: true }).click();
  await page.getByRole("link", { name: "New study set", exact: true }).click();
  await page.locator("#study-set-name").fill("Matching drill");
  await page.getByRole("checkbox", { name: /Hiragana Vowels/ }).check();
  await page.getByLabel("Exercise type").selectOption("matching");
  await page
    .getByRole("checkbox", { name: /Show definition after a correct answer/ })
    .check();
  await page.getByRole("button", { name: "Create study set" }).click();
  await page.getByRole("link", { name: "Start session" }).click();

  const selects = page.locator(".match-row select");
  const values = await selects.first().evaluate((select) =>
    Array.from((select as HTMLSelectElement).options)
      .map((option) => option.value)
      .filter((value) => value.length > 0),
  );
  const character = values.find((value) => /[\u3040-\u30ff]/u.test(value));
  const romaji = character === undefined ? undefined : KANA_ROMAJI[character];
  if (character === undefined || romaji === undefined) {
    throw new Error(`No kana option found in ${values.join(", ")}.`);
  }

  await selects.nth(0).selectOption(character);
  await selects.nth(1).selectOption(romaji);
  await page.getByRole("button", { name: "Submit answer" }).click();

  await expect(page.locator(".drill-feedback")).toHaveText("Correct");
  await expect(
    page
      .locator(".reading-chips")
      .getByText(`Character → ${character}`, { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Next card" })).toBeEnabled();
});

test("reading comprehension renders furigana and evaluates the passage", async ({
  page,
}) => {
  const answers: Readonly<Record<string, string>> = {
    "田中さんは何で会社へ行きますか。": "電車",
    "私の家族は何人ですか。": "四人",
    "週末に何をしましたか。": "公園でお弁当を食べました",
    "夏によく何をしますか。": "海へ行きます",
    "先週何をしましたか。": "日本語の本を三冊借りました",
    "電車の中でしてはいけないことは何ですか。": "携帯電話で話すこと",
  };

  await page.goto(rootUrl);
  await waitForReady(page);

  await page.getByRole("link", { name: "Study", exact: true }).click();
  await page.getByRole("link", { name: "New study set", exact: true }).click();
  await page.locator("#study-set-name").fill("Reading drill");
  await page.getByRole("checkbox", { name: /Foundation Reading/ }).check();
  await page.getByLabel("Exercise type").selectOption("comprehension");
  await page
    .getByRole("checkbox", { name: /Show definition after a correct answer/ })
    .check();
  await page.getByRole("button", { name: "Create study set" }).click();
  await page.getByRole("link", { name: "Start session" }).click();

  await expect(page.locator(".drill-passage")).toBeVisible();
  await expect(page.locator(".drill-passage rt").first()).toBeVisible();

  await page.getByRole("checkbox", { name: "Show furigana" }).uncheck();
  await expect(page.locator(".drill-passage rt")).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Show furigana" }).check();
  await expect(page.locator(".drill-passage rt").first()).toBeVisible();

  const question = (
    await page.locator(".drill-card__prompt").textContent()
  )?.trim();
  const answer = question === undefined ? undefined : answers[question];
  if (answer === undefined) {
    throw new Error(`No reading answer found for "${question ?? ""}".`);
  }

  await page.getByRole("radio", { name: answer, exact: true }).check();
  await page.getByRole("button", { name: "Submit answer" }).click();

  await expect(page.locator(".drill-feedback")).toHaveText("Correct");
  await expect(page.locator(".drill-explanation")).toBeVisible();
  await expect(page.getByRole("button", { name: "Next card" })).toBeEnabled();

  await page.getByRole("button", { name: "Look up selection" }).click();
  await expect(
    page.getByRole("heading", { name: "Local dictionary" }),
  ).toBeVisible();
  await expect(page.locator("#dictionary-query")).toHaveValue(question ?? "");
});
