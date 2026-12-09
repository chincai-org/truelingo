import type { AppContext } from "../../app-context";
import {
  type CollectionProgress,
  calculateStatistics,
  type StudyStatistics,
} from "../../progress/statistics";
import { loadSection } from "../../ui/async-section";
import { el, link } from "../../ui/dom";
import { createPage } from "../../ui/page";

function percent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

function metric(label: string, value: string): HTMLElement {
  return el("div", { className: "metric" }, [
    el("p", { className: "metric__label", text: label }),
    el("p", { className: "metric__value", text: value }),
  ]);
}

function metricGrid(
  entries: readonly { label: string; value: string }[],
): HTMLElement {
  return el(
    "section",
    {
      className: "metric-grid",
      attributes: { "aria-label": "Learning summary" },
    },
    entries.map((entry) => metric(entry.label, entry.value)),
  );
}

function collectionLink(collection: CollectionProgress): HTMLElement {
  return link(
    `#/library/${encodeURIComponent(collection.collectionId)}`,
    collection.name,
  );
}

function dataTable(
  caption: string,
  headers: readonly string[],
  rows: readonly (readonly (string | Node)[])[],
): HTMLElement {
  const table = el("table", { className: "stat-table" });
  const captionElement = el("caption", { text: caption });
  const headRow = el("tr");
  for (const header of headers) {
    headRow.append(el("th", { text: header, attributes: { scope: "col" } }));
  }
  const body = el("tbody");
  for (const row of rows) {
    const tr = el("tr");
    for (const [index, cell] of row.entries()) {
      const tag = index === 0 ? "th" : "td";
      const cellElement = el(tag, {
        ...(index === 0 ? { attributes: { scope: "row" } } : {}),
      });
      if (typeof cell === "string") {
        cellElement.textContent = cell;
      } else {
        cellElement.append(cell);
      }
      tr.append(cellElement);
    }
    body.append(tr);
  }
  table.append(captionElement, el("thead", {}, [headRow]), body);
  return el(
    "div",
    {
      className: "table-wrapper",
      attributes: {
        tabindex: "0",
        role: "region",
        "aria-label": caption,
      },
    },
    [table],
  );
}

function progressCell(
  value: number,
  total: number,
  label: string,
): HTMLElement {
  const wrapper = el("span", { className: "table-progress" });
  wrapper.append(
    el("progress", {
      className: "course-progress",
      attributes: {
        max: String(Math.max(total, 1)),
        value: String(value),
        "aria-label": label,
      },
    }),
    el("span", { text: `${value} / ${total}` }),
  );
  return wrapper;
}

function progressTable(
  caption: string,
  firstHeader: string,
  collections: readonly CollectionProgress[],
): HTMLElement {
  return dataTable(
    caption,
    [firstHeader, "Seen", "Known", "Due"],
    collections.map((collection) => [
      firstHeader === "Collection"
        ? collectionLink(collection)
        : collection.name,
      progressCell(
        collection.seen,
        collection.total,
        `${collection.name}: ${collection.seen} of ${collection.total} items seen`,
      ),
      percent(
        collection.seen === 0 ? null : collection.correct / collection.seen,
      ),
      String(collection.due),
    ]),
  );
}

function activityTable(statistics: StudyStatistics): HTMLElement {
  const maxReviews = Math.max(
    1,
    ...statistics.dailyActivity.map((day) => day.reviews),
  );
  return dataTable(
    "Daily review activity",
    ["Date", "Reviews", "Correct"],
    statistics.dailyActivity.map((day) => [
      day.date,
      el("span", { className: "table-progress" }, [
        el("progress", {
          className: "course-progress",
          attributes: {
            max: String(maxReviews),
            value: String(day.reviews),
            "aria-label": `${day.date}: ${day.reviews} reviews`,
          },
        }),
        el("span", { text: String(day.reviews) }),
      ]),
      String(day.correct),
    ]),
  );
}

function weakAreas(statistics: StudyStatistics): HTMLElement {
  if (statistics.weakAreas.length === 0) {
    return el("p", {
      className: "muted",
      text: "Review history will appear here once you have answered cards.",
    });
  }
  const list = el("ul", { className: "weak-list" });
  for (const area of statistics.weakAreas) {
    list.append(
      el("li", { className: "weak-list__item" }, [
        link(`#/library/${encodeURIComponent(area.collectionId)}`, area.name),
        el("span", {
          text: `${percent(area.accuracy)} over ${area.reviews} review${area.reviews === 1 ? "" : "s"}`,
        }),
      ]),
    );
  }
  return list;
}

function statisticsContent(
  statistics: StudyStatistics,
  showJlpt: boolean,
): HTMLElement {
  if (statistics.totalReviews === 0 && statistics.seenItems === 0) {
    return el("section", { className: "empty-state" }, [
      el("p", {
        className: "empty-state__symbol",
        text: "◎",
        attributes: { "aria-hidden": "true" },
      }),
      el("h2", { text: "No progress recorded yet" }),
      el("p", {
        className: "muted",
        text: "Statistics come from your local review history and study progress. Start a study session or open a course to begin.",
      }),
      el("div", { className: "button-row" }, [
        link("#/study", "Start studying", "button"),
        link("#/learn", "Browse courses", "button button--secondary"),
      ]),
    ]);
  }

  return el("div", { className: "progress-view" }, [
    metricGrid([
      { label: "Total reviews", value: String(statistics.totalReviews) },
      { label: "Accuracy", value: percent(statistics.accuracy) },
      {
        label: "Current streak",
        value: `${statistics.currentStreak} day${statistics.currentStreak === 1 ? "" : "s"}`,
      },
      {
        label: "Longest streak",
        value: `${statistics.longestStreak} day${statistics.longestStreak === 1 ? "" : "s"}`,
      },
      { label: "Due now", value: String(statistics.dueReviews) },
      {
        label: "Items seen",
        value: `${statistics.seenItems} / ${statistics.totalItems}`,
      },
    ]),
    el("section", { className: "panel" }, [
      el("h2", { className: "panel__title", text: "Daily activity" }),
      activityTable(statistics),
    ]),
    el("section", { className: "panel" }, [
      el("h2", { className: "panel__title", text: "Progress by category" }),
      dataTable(
        "Progress by content category",
        ["Category", "Seen", "Known", "Due"],
        statistics.categories.map((category) => [
          category.label,
          progressCell(
            category.seen,
            category.total,
            `${category.label}: ${category.seen} of ${category.total} items seen`,
          ),
          percent(
            category.seen === 0 ? null : category.correct / category.seen,
          ),
          String(category.due),
        ]),
      ),
    ]),
    el("section", { className: "panel" }, [
      el("h2", { className: "panel__title", text: "Progress by collection" }),
      progressTable(
        "Collection progress",
        "Collection",
        statistics.collections,
      ),
    ]),
    ...(showJlpt
      ? [
          el("section", { className: "panel" }, [
            el("h2", { className: "panel__title", text: "JLPT progress" }),
            progressTable("JLPT collection progress", "Level", statistics.jlpt),
          ]),
        ]
      : []),
    el("section", { className: "panel" }, [
      el("h2", { className: "panel__title", text: "Needs practice" }),
      weakAreas(statistics),
    ]),
  ]);
}

export function createProgressView(context: AppContext): HTMLElement {
  const body = el("div");

  loadSection({
    container: body,
    loadingText: "Calculating statistics…",
    load: async () => {
      const [progress, history] = await Promise.all([
        context.storage.getAll("progress"),
        context.storage.getAll("reviewHistory"),
      ]);
      return calculateStatistics({
        content: context.content,
        languageId: context.language.id,
        progress,
        history,
        now: Date.now(),
      });
    },
    render: (statistics) =>
      statisticsContent(statistics, context.language.id === "ja"),
  });

  return createPage({
    eyebrow: "Progress",
    title: "Learning statistics",
    intro:
      "Every number here is calculated from progress and review history stored on this device.",
    children: [body],
  });
}
