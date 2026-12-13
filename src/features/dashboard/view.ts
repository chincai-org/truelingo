import type { AppContext } from "../../app-context";
import { levelMeta } from "../../content/levels";
import type { CourseSummary } from "../../courses/service";
import {
  calculateStatistics,
  type DailyActivity,
  type StudyStatistics,
} from "../../progress/statistics";
import type { StudySetRecord } from "../../storage/types";
import { loadSection } from "../../ui/async-section";
import { el, link } from "../../ui/dom";
import { createPage } from "../../ui/page";
import { courseHref, lessonHref, progressLabel } from "../learn/dashboard";
import { dailyCard, dailyHighlight } from "./daily";

interface DashboardData {
  readonly daily: HTMLElement | undefined;
  readonly summaries: readonly CourseSummary[];
  readonly studySets: readonly StudySetRecord[];
  readonly statistics: StudyStatistics;
}

function metric(label: string, value: string): HTMLElement {
  return el("div", { className: "metric" }, [
    el("p", { className: "metric__label", text: label }),
    el("p", { className: "metric__value", text: value }),
  ]);
}

interface LevelDeck {
  readonly meta: NonNullable<ReturnType<typeof levelMeta>>;
  readonly collectionId: string;
  readonly collectionName: string;
  readonly itemCount: number;
}

function levelDecks(context: AppContext): HTMLElement | undefined {
  const decks: LevelDeck[] = [];
  for (const collection of context.catalog.list({
    languageId: context.language.id,
  })) {
    const meta = levelMeta(collection.level);
    if (meta === undefined) {
      continue;
    }
    decks.push({
      meta,
      collectionId: collection.id,
      collectionName: collection.name,
      itemCount: collection.itemCount,
    });
  }
  if (decks.length === 0) {
    return undefined;
  }
  decks.sort((left, right) => left.meta.order - right.meta.order);

  const grid = el("div", { className: "level-grid" });
  for (const deck of decks) {
    grid.append(
      el(
        "a",
        {
          className: "level-card",
          attributes: {
            href: `#/library/${encodeURIComponent(deck.collectionId)}`,
            "aria-label": `${deck.meta.level} ${deck.meta.detail}: ${deck.collectionName}, ${deck.itemCount} cards`,
          },
        },
        [
          el("span", {
            className: "level-badge",
            text: deck.meta.level,
            attributes: { "data-level": deck.meta.level },
          }),
          el("span", {
            className: "level-card__detail",
            text: deck.meta.detail,
          }),
          el("span", {
            className: "level-card__count",
            text: `${deck.itemCount} card${deck.itemCount === 1 ? "" : "s"}`,
          }),
          el("span", {
            className: "level-card__description",
            text: deck.meta.description,
          }),
          el("span", {
            className: "level-card__arrow",
            text: "→",
            attributes: { "aria-hidden": "true" },
          }),
        ],
      ),
    );
  }

  const framework = decks[0]?.meta.framework;
  return el(
    "section",
    {
      className: "level-section",
      attributes: { "aria-labelledby": "level-decks-title" },
    },
    [
      el("div", { className: "section-heading" }, [
        el("h2", {
          className: "section-heading__title",
          text:
            framework === "JLPT"
              ? "JLPT reading decks"
              : "CEFR vocabulary decks",
          attributes: { id: "level-decks-title" },
        }),
        el("p", {
          className: "section-heading__text",
          text:
            framework === "JLPT"
              ? "Browse vocabulary by JLPT level."
              : "Browse vocabulary by CEFR level, from A1 to C2.",
        }),
      ]),
      grid,
    ],
  );
}

function continuePanel(summaries: readonly CourseSummary[]): HTMLElement {
  const active = summaries.find((summary) => !summary.completed);
  if (active?.nextLesson === undefined) {
    return el("section", { className: "panel" }, [
      el("h2", { className: "panel__title", text: "Continue learning" }),
      el("p", {
        className: "panel__text",
        text: "Every course is complete. Review a lesson or start a study session to keep your reviews current.",
      }),
      el("div", { className: "button-row" }, [
        link("#/study", "Open study sets", "button"),
        link("#/learn", "Browse courses", "button button--secondary"),
      ]),
    ]);
  }

  return el("section", { className: "panel" }, [
    el("h2", { className: "panel__title", text: "Continue learning" }),
    el("p", { className: "eyebrow", text: active.course.title }),
    el("p", {
      className: "panel__text",
      text: `Next lesson: ${active.nextLesson.lesson.title} · ${progressLabel(active)}`,
    }),
    el("div", { className: "button-row" }, [
      link(
        lessonHref(active.course.id, active.nextLesson.lesson.id),
        active.completedLessons === 0 ? "Start the course" : "Continue lesson",
        "button",
      ),
      link(
        courseHref(active.course.id),
        "Course overview",
        "button button--secondary",
      ),
    ]),
  ]);
}

function duePanel(statistics: StudyStatistics): HTMLElement {
  return el("section", { className: "panel" }, [
    el("h2", { className: "panel__title", text: "Due reviews" }),
    el("p", {
      className: "dashboard-figure",
      text: String(statistics.dueReviews),
    }),
    el("p", {
      className: "panel__text",
      text:
        statistics.dueReviews === 0
          ? "Nothing is due right now. New cards appear when a study set has unseen items."
          : `${statistics.dueReviews} card${statistics.dueReviews === 1 ? " is" : "s are"} ready for review.`,
    }),
    link("#/study", "Open study sets", "button"),
  ]);
}

function activityPanel(statistics: StudyStatistics): HTMLElement {
  const days = statistics.dailyActivity.slice(-7);
  const max = Math.max(1, ...days.map((day) => day.reviews));
  const list = el("ul", { className: "activity-list" });
  for (const day of days) {
    list.append(activityRow(day, max));
  }
  return el("section", { className: "panel" }, [
    el("h2", { className: "panel__title", text: "Daily activity" }),
    list,
  ]);
}

function activityRow(day: DailyActivity, max: number): HTMLElement {
  return el("li", { className: "activity-list__item" }, [
    el("span", { className: "activity-list__date", text: day.date }),
    el("progress", {
      className: "course-progress",
      attributes: {
        max: String(max),
        value: String(day.reviews),
        "aria-label": `${day.date}: ${day.reviews} reviews, ${day.correct} correct`,
      },
    }),
    el("span", {
      className: "activity-list__value",
      text: String(day.reviews),
    }),
  ]);
}

function recentSets(
  context: AppContext,
  studySets: readonly StudySetRecord[],
): HTMLElement {
  const recent = [...studySets]
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, 3);
  if (recent.length === 0) {
    return el("section", { className: "panel" }, [
      el("h2", { className: "panel__title", text: "Recent study sets" }),
      el("p", {
        className: "panel__text",
        text: "No study sets yet. Create one to start reviewing content from your collections.",
      }),
      link("#/study/new", "Create a study set", "button"),
    ]);
  }

  const list = el("ul", { className: "compact-list" });
  for (const studySet of recent) {
    const names = studySet.collectionIds
      .map(
        (collectionId) =>
          context.catalog.entry(collectionId)?.name ??
          context.content.get(collectionId)?.name,
      )
      .filter((name): name is string => name !== undefined);
    list.append(
      el("li", { className: "compact-list__item" }, [
        link(
          `#/study/${encodeURIComponent(studySet.id)}`,
          studySet.name,
          "compact-list__title",
        ),
        el("span", {
          className: "muted",
          text: names.length === 0 ? "No collections" : names.join(" · "),
        }),
      ]),
    );
  }
  return el("section", { className: "panel" }, [
    el("h2", { className: "panel__title", text: "Recent study sets" }),
    list,
    link("#/study", "All study sets", "text-link"),
  ]);
}

function courseProgression(summaries: readonly CourseSummary[]): HTMLElement {
  const list = el("ul", { className: "compact-list" });
  for (const summary of summaries) {
    const progress = el("progress", {
      className: "course-progress",
      attributes: {
        max: String(Math.max(summary.totalLessons, 1)),
        value: String(summary.completedLessons),
        "aria-label": `${summary.course.title}: ${progressLabel(summary)}`,
      },
    });
    list.append(
      el("li", { className: "compact-list__item" }, [
        link(
          courseHref(summary.course.id),
          summary.course.title,
          "compact-list__title",
        ),
        progress,
        el("span", { className: "muted", text: progressLabel(summary) }),
      ]),
    );
  }
  return el("section", { className: "panel" }, [
    el("h2", { className: "panel__title", text: "Course progression" }),
    list,
  ]);
}

function recommendations(
  summaries: readonly CourseSummary[],
  statistics: StudyStatistics,
): HTMLElement {
  const items: HTMLElement[] = [];
  if (statistics.dueReviews > 0) {
    items.push(
      link(
        "#/study",
        `Review ${statistics.dueReviews} due card${statistics.dueReviews === 1 ? "" : "s"}`,
        "recommendation",
      ),
    );
  }
  const active = summaries.find((summary) => !summary.completed);
  if (active?.nextLesson !== undefined) {
    items.push(
      link(
        lessonHref(active.course.id, active.nextLesson.lesson.id),
        `Continue ${active.course.title}: ${active.nextLesson.lesson.title}`,
        "recommendation",
      ),
    );
  }
  const weakest = statistics.weakAreas[0];
  if (weakest !== undefined && weakest.accuracy < 0.8) {
    items.push(
      link(
        `#/library/${encodeURIComponent(weakest.collectionId)}`,
        `Practise ${weakest.name} (${Math.round(weakest.accuracy * 100)}% correct)`,
        "recommendation",
      ),
    );
  }
  if (statistics.newItems > 0) {
    items.push(
      link(
        "#/library",
        `Browse ${statistics.newItems} unseen learning item${statistics.newItems === 1 ? "" : "s"}`,
        "recommendation",
      ),
    );
  }

  const list = el("ul", { className: "recommendation-list" });
  for (const item of items.slice(0, 3)) {
    list.append(el("li", { className: "recommendation-list__item" }, [item]));
  }
  if (list.childElementCount === 0) {
    list.append(
      el("li", {
        className: "muted",
        text: "You are up to date. Choose any course or study set to keep practising.",
      }),
    );
  }

  return el("section", { className: "panel" }, [
    el("h2", { className: "panel__title", text: "Suggested next steps" }),
    list,
  ]);
}

function dashboardContent(
  context: AppContext,
  data: DashboardData,
): HTMLElement {
  const { summaries, statistics, studySets } = data;
  const completedCourses = summaries.filter(
    (summary) => summary.completed,
  ).length;

  const levels = levelDecks(context);
  return el("div", { className: "dashboard" }, [
    el(
      "section",
      {
        className: "metric-grid",
        attributes: { "aria-label": "Learning summary" },
      },
      [
        metric("Due now", String(statistics.dueReviews)),
        metric(
          "Current streak",
          `${statistics.currentStreak} day${statistics.currentStreak === 1 ? "" : "s"}`,
        ),
        metric("Total reviews", String(statistics.totalReviews)),
        metric("Courses complete", `${completedCourses} / ${summaries.length}`),
      ],
    ),
    ...(levels === undefined ? [] : [levels]),
    el("div", { className: "dashboard-grid" }, [
      continuePanel(summaries),
      duePanel(statistics),
      activityPanel(statistics),
      recentSets(context, studySets),
      courseProgression(summaries),
      recommendations(summaries, statistics),
    ]),
  ]);
}

export function createDashboardView(context: AppContext): HTMLElement {
  const body = el("div");
  const dailySlot = el("div");

  loadSection({
    container: body,
    loadingText: "Loading your dashboard…",
    load: async () => {
      // Only the active language is needed. Unloaded languages stay deferred
      // until the learner switches to them.
      await context.contentStore.ensureLanguage(context.language.id);
      const [summaries, studySets, progress, history] = await Promise.all([
        (await context.courses.summaries()).filter(
          (summary) => summary.course.languageId === context.language.id,
        ),
        context.study.list(),
        context.storage.getAll("progress"),
        context.storage.getAll("reviewHistory"),
      ]);
      return {
        daily: dailyCard(dailyHighlight(context.content, context.language.id)),
        summaries,
        studySets,
        statistics: calculateStatistics({
          content: context.content,
          languageId: context.language.id,
          progress,
          history,
          now: Date.now(),
          activityDays: 7,
        }),
      };
    },
    render: (data) => {
      if (data.daily === undefined) {
        dailySlot.replaceChildren();
      } else {
        dailySlot.replaceChildren(data.daily);
      }
      return dashboardContent(context, data);
    },
  });

  return createPage({
    eyebrow: "Dashboard",
    title: `Build a better ${context.language.name} habit.`,
    intro:
      "Pick up the next lesson, review what is due, and see progress calculated from records stored on this device.",
    hero: true,
    headerAside: dailySlot,
    children: [body],
  });
}
