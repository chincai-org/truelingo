import type { AppContext } from "../../app-context";
import {
  CONTENT_CATEGORIES,
  CONTENT_CATEGORY_LABELS,
  type ContentCategory,
} from "../../content/types";
import type { RouteContext } from "../../core/router";
import type { ReferenceEntry } from "../../reference/search";
import { referenceIndex, searchReferences } from "../../reference/search";
import { el, link } from "../../ui/dom";
import { createPage } from "../../ui/page";
import { createPronouncer, type Pronouncer } from "../../ui/pronounce";

function isCategory(value: string | undefined): value is ContentCategory {
  return (CONTENT_CATEGORIES as readonly string[]).includes(value ?? "");
}

function itemHref(collectionId: string, itemId: string): string {
  return `#/library/${encodeURIComponent(collectionId)}/item/${encodeURIComponent(itemId)}`;
}

function resultCard(
  entry: ReferenceEntry,
  pronouncer: Pronouncer,
): HTMLElement {
  return el("article", { className: "reference-result" }, [
    el("div", { className: "reference-result__heading" }, [
      el("div", { className: "reference-result__title-row" }, [
        el("h2", { className: "reference-result__title" }, [
          link(itemHref(entry.item.collectionId, entry.item.id), entry.primary),
        ]),
        pronouncer.button(entry.item, entry.primary),
      ]),
      el("span", {
        className: "reference-result__kind",
        text: CONTENT_CATEGORY_LABELS[entry.item.type],
      }),
    ]),
    el("p", {
      className: "reference-result__secondary",
      text: entry.secondary,
      attributes: { lang: entry.item.languageId },
    }),
    el("p", {
      className: "reference-result__meta",
      text: `${entry.collectionName}${entry.item.level === undefined ? "" : ` · ${entry.item.level}`}`,
    }),
  ]);
}

export function createDictionaryView(
  context: AppContext,
  route: RouteContext,
): HTMLElement {
  const query = route.query.get("q")?.trim() ?? "";
  const categoryParam = route.query.get("category") ?? undefined;
  const category = isCategory(categoryParam) ? categoryParam : undefined;

  const input = el("input", {
    className: "form-input",
    attributes: {
      id: "dictionary-query",
      name: "q",
      type: "search",
      value: query,
      placeholder: "Word, reading, or meaning",
      autocomplete: "off",
    },
  });
  const select = el("select", {
    className: "form-input",
    attributes: { id: "dictionary-category", name: "category" },
  });
  select.append(
    el("option", { text: "All categories", attributes: { value: "" } }),
  );
  for (const value of CONTENT_CATEGORIES) {
    const option = el("option", {
      text: CONTENT_CATEGORY_LABELS[value],
      attributes: { value },
    });
    if (value === category) {
      option.selected = true;
    }
    select.append(option);
  }

  const form = el("form", { className: "dictionary-search" }, [
    el("label", {
      className: "visually-hidden",
      text: "Search installed content",
      attributes: {
        for: "dictionary-query",
      },
    }),
    input,
    el("label", {
      className: "visually-hidden",
      text: "Filter by category",
      attributes: {
        for: "dictionary-category",
      },
    }),
    select,
    el("button", {
      className: "button",
      text: "Search",
      attributes: { type: "submit" },
    }),
  ]);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (input.value.trim().length > 0) {
      params.set("q", input.value.trim());
    }
    if (select.value.length > 0) {
      params.set("category", select.value);
    }
    const suffix = params.toString();
    window.location.hash = `#/dictionary${suffix.length === 0 ? "" : `?${suffix}`}`;
  });

  const index = referenceIndex(context.content, context.language);
  const result = searchReferences(index, context.language, {
    query,
    ...(category === undefined ? {} : { category }),
  });

  const pronouncer = createPronouncer();

  const status = el("p", {
    className: "muted",
    text:
      query.length === 0
        ? `Searching ${index.length.toLocaleString()} installed items. Type a word, reading, meaning, or grammar point.`
        : `${result.total.toLocaleString()} result${result.total === 1 ? "" : "s"} for “${query}”${category === undefined ? "" : ` in ${CONTENT_CATEGORY_LABELS[category]}`}.`,
    attributes: { role: "status", "aria-live": "polite" },
  });

  const results = el("div", { className: "reference-results" });
  if (result.entries.length === 0) {
    results.append(
      el("div", { className: "empty-state" }, [
        el("p", {
          className: "empty-state__symbol",
          text: "◎",
          attributes: { "aria-hidden": "true" },
        }),
        el("h2", { text: "No matching content" }),
        el("p", {
          className: "muted",
          text:
            query.length === 0
              ? "Choose a category or start typing to search."
              : "Try a shorter query, a different spelling, or a different category.",
        }),
      ]),
    );
  } else {
    results.append(
      ...result.entries.map((entry) => resultCard(entry, pronouncer)),
    );
  }
  if (result.truncated) {
    results.append(
      el("p", {
        className: "muted",
        text: `Showing the first ${result.entries.length} results. Narrow the query to see more.`,
      }),
    );
  }

  const clear = el("div", { className: "button-row" }, [
    link("#/dictionary", "Clear search", "button button--secondary"),
    link("#/library", "Browse library", "button button--secondary"),
  ]);

  return createPage({
    eyebrow: "Reference",
    title: "Local dictionary",
    intro: `Search your installed ${context.language.name} content. Everything runs on this device; no remote API is used.`,
    children: [pronouncer.notice, form, status, results, clear],
  });
}
