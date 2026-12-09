import type { ContentRegistry } from "../../content/registry";
import type { ContentItem } from "../../content/types";
import { el, link } from "../../ui/dom";

export type DailyHighlight =
  | {
      readonly kind: "kanji";
      readonly collectionId: string;
      readonly itemId: string;
      readonly character: string;
      readonly meanings: readonly string[];
      readonly readings: readonly string[];
    }
  | {
      readonly kind: "word";
      readonly collectionId: string;
      readonly itemId: string;
      readonly word: string;
      readonly meanings: readonly string[];
    };

/**
 * Rotates through a real built-in collection by UTC day. Nothing is generated:
 * the card always links to the exact item it displays.
 */
export function dailyHighlight(
  content: ContentRegistry,
  languageId: string,
  now: number = Date.now(),
): DailyHighlight | undefined {
  const day = Math.floor(now / 86_400_000);
  const pick = (items: readonly ContentItem[]): ContentItem | undefined =>
    items[((day % items.length) + items.length) % items.length];

  if (languageId === "ja") {
    const collection = content.get("ja-kanji-foundation");
    const item = pick(collection?.items ?? []);
    if (collection === undefined || item?.type !== "kanji") {
      return undefined;
    }
    return {
      kind: "kanji",
      collectionId: collection.id,
      itemId: item.id,
      character: item.data.character,
      meanings: item.data.meanings,
      readings: [item.data.onyomi[0], item.data.kunyomi[0]].filter(
        (reading): reading is string => reading !== undefined,
      ),
    };
  }

  if (languageId === "ru") {
    const collection = content.get("ru-vocabulary-core");
    const item = pick(collection?.items ?? []);
    if (collection === undefined || item?.type !== "vocabulary") {
      return undefined;
    }
    return {
      kind: "word",
      collectionId: collection.id,
      itemId: item.id,
      word: item.data.word,
      meanings: item.data.meanings,
    };
  }

  return undefined;
}

function itemHref(collectionId: string, itemId: string): string {
  return `#/library/${encodeURIComponent(collectionId)}/item/${encodeURIComponent(itemId)}`;
}

function languageLabel(highlight: DailyHighlight): string {
  return highlight.kind === "kanji" ? "ja" : "ru";
}

/** Every supported language gets the same daily card, worded for its content. */
export function dailyCard(
  highlight: DailyHighlight | undefined,
): HTMLElement | undefined {
  if (highlight === undefined) {
    return undefined;
  }

  const isKanji = highlight.kind === "kanji";
  const label = isKanji ? "Kanji of the day" : "Russian word of the day";
  const reading = isKanji ? highlight.readings.join(" · ") : "";

  const card = el("article", {
    className: `daily-card daily-card--${highlight.kind}${isKanji ? "" : " daily-card--word"}`,
    attributes: { "aria-label": label },
  });
  card.append(
    el("h2", { className: "daily-card__eyebrow", text: label }),
    el("p", {
      className: "daily-card__character",
      text: isKanji ? highlight.character : highlight.word,
      attributes: { lang: languageLabel(highlight) },
    }),
    el("p", {
      className: "daily-card__meaning",
      text: highlight.meanings.slice(0, 2).join(", "),
    }),
  );
  if (reading !== "") {
    card.append(
      el("p", {
        className: "daily-card__reading",
        text: reading,
        attributes: { lang: languageLabel(highlight) },
      }),
    );
  }
  card.append(
    link(
      itemHref(highlight.collectionId, highlight.itemId),
      isKanji ? "Open kanji" : "Open word",
      "daily-card__link",
    ),
  );
  return card;
}
