import type { AppContext } from "../../app-context";
import type { StudySetRecord } from "../../storage/types";
import { loadSection } from "../../ui/async-section";
import { el, link } from "../../ui/dom";
import { createPage } from "../../ui/page";

function collectionSummary(
  context: AppContext,
  studySet: StudySetRecord,
): string {
  if (studySet.collectionIds.length === 0) {
    return "No collections selected";
  }
  return studySet.collectionIds
    .map(
      (collectionId) =>
        context.catalog.entry(collectionId)?.name ??
        context.content.get(collectionId)?.name ??
        collectionId,
    )
    .join(" · ");
}

function createStudySetTile(
  context: AppContext,
  studySet: StudySetRecord,
): HTMLElement {
  const href = `#/study/${encodeURIComponent(studySet.id)}`;
  return el("article", { className: "study-set-tile" }, [
    el("p", { className: "eyebrow", text: "Study set" }),
    el("h2", { className: "study-set-tile__title", text: studySet.name }),
    el("p", {
      className: "study-set-tile__collections",
      text: collectionSummary(context, studySet),
    }),
    el("div", { className: "button-row" }, [
      link(href, "Continue", "button"),
      link(`${href}/edit`, "Edit settings", "button button--secondary"),
    ]),
  ]);
}

export function createStudyDashboardView(context: AppContext): HTMLElement {
  const list = el("div");

  const load = (): void => {
    loadSection({
      container: list,
      loadingText: "Loading study sets…",
      load: () => context.study.list(),
      render: (allStudySets) => {
        // A set built from another language's collections is not useful here.
        const studySets = allStudySets.filter((studySet) =>
          studySet.collectionIds.some(
            (collectionId) =>
              (context.catalog.entry(collectionId)?.languageId ??
                context.content.get(collectionId)?.languageId) ===
              context.language.id,
          ),
        );
        if (studySets.length === 0) {
          return el("section", { className: "empty-state" }, [
            el("p", {
              className: "empty-state__symbol",
              text: "◎",
              attributes: { "aria-hidden": "true" },
            }),
            el("h2", { text: "No study sets yet" }),
            el("p", {
              className: "muted",
              text: "Create a set from the decks you want to practise.",
            }),
            link("#/study/new", "Create your first set", "button"),
          ]);
        }

        const grid = el("section", {
          className: "study-set-grid",
          attributes: { "aria-label": "Study sets" },
        });
        for (const studySet of studySets) {
          grid.append(createStudySetTile(context, studySet));
        }
        return grid;
      },
    });
  };

  load();

  return createPage({
    eyebrow: "Study",
    title: "Study sets",
    intro:
      "Pick up where you left off, or build a focused set from the content you want to practise.",
    children: [
      el("div", { className: "button-row" }, [
        link("#/study/new", "New study set", "button"),
      ]),
      list,
    ],
  });
}
