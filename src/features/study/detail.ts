import type { AppContext } from "../../app-context";
import { describeError } from "../../core/errors";
import type { StudySetRecord } from "../../storage/types";
import { formatAccuracy } from "../../study/stats";
import type { StudyStats } from "../../study/types";
import { loadSection } from "../../ui/async-section";
import { createConfirmDialog } from "../../ui/confirm-dialog";
import { el, link } from "../../ui/dom";
import { createPage } from "../../ui/page";

function collectionSummary(
  context: AppContext,
  studySet: StudySetRecord,
): string {
  if (studySet.collectionIds.length === 0) {
    return "No collections selected. Edit this study set to add content.";
  }
  return studySet.collectionIds
    .map(
      (collectionId) => context.content.get(collectionId)?.name ?? collectionId,
    )
    .join(" · ");
}

function createStats(stats: StudyStats): HTMLElement {
  const progress = el("progress", {
    className: "study-progress",
    attributes: {
      max: String(Math.max(stats.totalCards, 1)),
      value: String(stats.seenCards),
      "aria-label": "Cards seen in this study set",
    },
  });

  return el("section", { className: "study-stats" }, [
    el("div", { className: "study-stat" }, [
      el("strong", {
        text: `${stats.seenCards} / ${stats.totalCards}`,
      }),
      el("span", { text: "cards seen" }),
    ]),
    el("div", { className: "study-stat" }, [
      el("strong", {
        text:
          stats.totalCards === 0
            ? "—"
            : `${Math.round((stats.seenCards / stats.totalCards) * 100)}%`,
      }),
      el("span", { text: "of the set seen" }),
    ]),
    el("div", { className: "study-stat" }, [
      el("strong", {
        text: formatAccuracy(stats),
      }),
      el("span", { text: "overall accuracy" }),
    ]),
    progress,
  ]);
}

export function createStudySetView(
  context: AppContext,
  studySetId: string,
): HTMLElement {
  const page = createPage({
    eyebrow: "Study",
    title: "Study set",
    intro:
      "Start a session, review the collection membership, or adjust scheduling.",
    children: [],
  });
  const content = el("div");
  page.append(content);
  let notice = "";

  const load = (): void => {
    loadSection({
      container: content,
      loadingText: "Loading this study set…",
      load: async () => {
        const studySet = await context.study.get(studySetId);
        if (studySet === undefined) {
          return undefined;
        }
        const queue = await context.study.getQueue(studySetId, { limit: 1 });
        return { studySet, stats: queue.stats };
      },
      render: (data) => {
        if (data === undefined) {
          return el("section", { className: "panel" }, [
            el("h2", {
              className: "panel__title",
              text: "Study set not found",
            }),
            el("p", {
              className: "panel__text",
              text: "This study set may have been deleted.",
            }),
            link("#/study", "Back to study sets", "button"),
          ]);
        }

        const { studySet, stats } = data;
        const heading = page.querySelector<HTMLElement>(".page-header__title");
        if (heading !== null) {
          heading.textContent = studySet.name;
        }
        if (page.isConnected) {
          document.title = `${studySet.name} · TrueLingo`;
        }
        const resetDialog = createConfirmDialog({
          id: "reset-progress-dialog",
          title: "Reset progress?",
          text: "This removes every progress record for this study set. Review history stays available in backups.",
          confirmLabel: "Reset progress",
          onConfirm: async () => {
            try {
              await context.study.resetProgress(studySet.id);
              notice = "Progress reset.";
            } catch (error) {
              notice = describeError(error);
            }
            load();
          },
        });
        const deleteDialog = createConfirmDialog({
          id: "delete-study-set-dialog",
          title: "Delete study set?",
          text: "This deletes the study set, its progress, and its review history. This cannot be undone.",
          confirmLabel: "Delete study set",
          onConfirm: async () => {
            try {
              await context.study.remove(studySet.id);
              window.location.hash = "#/study";
            } catch (error) {
              notice = describeError(error);
              load();
            }
          },
        });

        const resetButton = el("button", {
          className: "button button--secondary",
          text: "Reset progress",
          attributes: { type: "button" },
        });
        resetButton.addEventListener("click", resetDialog.open);
        const deleteButton = el("button", {
          className: "button button--danger",
          text: "Delete study set",
          attributes: { type: "button" },
        });
        deleteButton.addEventListener("click", deleteDialog.open);

        return el("div", { className: "study-detail" }, [
          el("p", {
            className: "muted",
            text: collectionSummary(context, studySet),
          }),
          createStats(stats),
          el("div", { className: "button-row" }, [
            link(
              `#/study/${encodeURIComponent(studySet.id)}/session`,
              "Start session",
              "button",
            ),
            link(
              `#/study/${encodeURIComponent(studySet.id)}/edit`,
              "Edit settings",
              "button button--secondary",
            ),
            link("#/study", "All study sets", "button button--secondary"),
          ]),
          notice.length > 0
            ? el("p", {
                className: "study-note",
                text: notice,
                attributes: { role: "status", "aria-live": "polite" },
              })
            : "",
          el("section", { className: "danger-zone" }, [
            el("div", {}, [
              el("h2", { text: "Reset or delete" }),
              el("p", {
                className: "muted",
                text: "These actions permanently affect this study set.",
              }),
            ]),
            el("div", { className: "button-row" }, [resetButton, deleteButton]),
          ]),
          resetDialog.dialog,
          deleteDialog.dialog,
        ]);
      },
    });
  };

  load();

  return page;
}
