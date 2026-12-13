import type { AppContext } from "../../app-context";
import { describeError } from "../../core/errors";
import { formatAccuracy } from "../../study/stats";
import type { StudyCard, StudyQueue, StudyStats } from "../../study/types";
import { el, link } from "../../ui/dom";
import { createPage } from "../../ui/page";
import { createExerciseCard } from "./exercise-card";

const BATCH_LIMIT = 10;

function loading(text: string): HTMLElement {
  return el("p", {
    className: "muted",
    text,
    attributes: { role: "status", "aria-live": "polite" },
  });
}

export function createStudySessionView(
  context: AppContext,
  studySetId: string,
): HTMLElement {
  const container = el("div", { className: "study-session" });

  void (async () => {
    container.replaceChildren(loading("Preparing your session…"));
    try {
      const studySet = await context.study.get(studySetId);
      if (studySet === undefined) {
        container.replaceChildren(
          el("section", { className: "panel" }, [
            el("h2", {
              className: "panel__title",
              text: "Study set not found",
            }),
            link("#/study", "Back to study sets", "button"),
          ]),
        );
        return;
      }

      await context.study.startSession(studySetId);
      const queue = await context.study.getQueue(studySetId, {
        limit: BATCH_LIMIT,
      });
      renderSession(queue);
    } catch (error) {
      container.replaceChildren(
        el("p", {
          className: "form-error",
          text: describeError(error),
          attributes: { role: "alert" },
        }),
        link("#/study", "Back to study sets", "button button--secondary"),
      );
    }
  })();

  function renderSession(queue: StudyQueue): void {
    let stats: StudyStats = queue.stats;
    let batch: readonly StudyCard[] = queue.cards;
    let index = 0;
    let sessionSeen = 0;
    let sessionCorrect = 0;
    let reviewPile = 0;
    let loadingNext = false;
    let prefetched: Promise<StudyQueue> | null = null;
    const pending = new Set<Promise<void>>();

    const live = el("p", {
      className: "visually-hidden",
      attributes: { role: "status", "aria-live": "polite" },
    });

    const seenValue = el("strong");
    const sessionValue = el("strong");
    const accuracyValue = el("strong");
    const pileValue = el("strong");
    const progress = el("progress", {
      className: "study-progress",
      attributes: {
        max: "1",
        value: "0",
        "aria-label": "Cards seen in this study set",
      },
    });

    const updateStats = (): void => {
      seenValue.textContent = `${stats.seenCards} / ${stats.totalCards}`;
      sessionValue.textContent = `${sessionCorrect} / ${sessionSeen}`;
      accuracyValue.textContent = formatAccuracy(stats);
      pileValue.textContent = String(reviewPile);
      progress.max = Math.max(stats.totalCards, 1);
      progress.value = stats.seenCards;
      progress.textContent = `${stats.seenCards} of ${stats.totalCards} cards seen`;
    };

    const cardRegion = el("div", { className: "drill-region" });

    const shell = el("section", { className: "study-session__body" }, [
      el("div", { className: "study-session__heading" }, [
        link(
          `#/study/${encodeURIComponent(studySetId)}`,
          "← Back to study set",
          "text-link",
        ),
        el("h2", { text: queue.studySetName }),
        el("p", {
          className: "muted",
          text:
            queue.collectionNames.length > 0
              ? queue.collectionNames.join(" · ")
              : "No collections selected",
        }),
      ]),
      el("div", { className: "study-stats" }, [
        el("div", { className: "study-stat" }, [
          seenValue,
          el("span", { text: "cards seen" }),
        ]),
        el("div", { className: "study-stat" }, [
          sessionValue,
          el("span", { text: "session correct" }),
        ]),
        el("div", { className: "study-stat" }, [
          accuracyValue,
          el("span", { text: "overall accuracy" }),
        ]),
        el("div", { className: "study-stat" }, [
          pileValue,
          el("span", { text: "review pile" }),
        ]),
        progress,
      ]),
      live,
      cardRegion,
    ]);

    container.replaceChildren(shell);

    const showEmpty = (): void => {
      const hasContent = stats.totalCards > 0;
      cardRegion.replaceChildren(
        el("section", { className: "empty-state" }, [
          el("p", {
            className: "empty-state__symbol",
            text: hasContent ? "✓" : "◎",
            attributes: { "aria-hidden": "true" },
          }),
          el("h2", {
            text: hasContent ? "You are all caught up" : "No cards available",
          }),
          el("p", {
            className: "muted",
            text: hasContent
              ? "No cards are due in this study set right now."
              : "Add a content collection to this study set before starting a session.",
          }),
          el("div", { className: "button-row" }, [
            link(
              `#/study/${encodeURIComponent(studySetId)}/edit`,
              "Edit this study set",
              "button button--secondary",
            ),
            link("#/study", "All study sets", "button button--secondary"),
          ]),
        ]),
      );
    };

    const requestNextBatch = (): Promise<StudyQueue> =>
      context.study.getQueue(studySetId, {
        limit: BATCH_LIMIT,
        excludedItemIds: batch.map((card) => card.itemId),
      });

    const maybePrefetch = (): void => {
      if (
        prefetched === null &&
        batch.length > 0 &&
        batch.length - index <= 3
      ) {
        const request = requestNextBatch();
        prefetched = request;
        void request.catch(() => {
          if (prefetched === request) {
            prefetched = null;
          }
        });
      }
    };

    const takeNextBatch = async (): Promise<StudyQueue> => {
      const request = prefetched;
      if (request === null) {
        return requestNextBatch();
      }
      try {
        return await request;
      } finally {
        if (prefetched === request) {
          prefetched = null;
        }
      }
    };

    const renderCurrentCard = (): void => {
      const card = batch[index];
      if (card === undefined) {
        showEmpty();
        return;
      }

      const element = createExerciseCard({
        context,
        card,
        index,
        batchSize: batch.length,
        settings: queue.settings,
        onAnswer: (correct) => {
          live.textContent = correct
            ? "Correct."
            : "Not quite. The answer is shown.";

          const save = context.study
            .review(studySetId, card.itemId, correct)
            .then(() => {
              sessionSeen += 1;
              if (correct) {
                sessionCorrect += 1;
              } else {
                reviewPile += 1;
              }
              stats = {
                ...stats,
                seenCards: stats.seenCards + (card.seen ? 0 : 1),
                correctCards:
                  stats.correctCards +
                  (correct && (!card.seen || card.previousStatus !== "correct")
                    ? 1
                    : 0) -
                  (!correct && card.seen && card.previousStatus === "correct"
                    ? 1
                    : 0),
              };
              updateStats();
            });
          pending.add(save);
          void save.then(
            () => pending.delete(save),
            () => pending.delete(save),
          );
          return save;
        },
        onNext: () => {
          void advance();
        },
      });

      cardRegion.replaceChildren(element);
      element
        .querySelector<HTMLElement>("input, select, .answer-area button")
        ?.focus();
      maybePrefetch();
    };

    const advance = async (): Promise<void> => {
      if (loadingNext) {
        return;
      }
      if (index + 1 < batch.length) {
        index += 1;
        renderCurrentCard();
        return;
      }

      loadingNext = true;
      cardRegion.replaceChildren(loading("Loading the next batch…"));
      await Promise.allSettled([...pending]);

      try {
        const nextQueue = await takeNextBatch();
        batch = nextQueue.cards;
        index = 0;
        updateStats();
        renderCurrentCard();
      } catch (nextError) {
        const retry = el("button", {
          className: "button",
          text: "Try again",
          attributes: { type: "button" },
        });
        retry.addEventListener("click", () => {
          void advance();
        });
        cardRegion.replaceChildren(
          el("p", {
            className: "form-error",
            text: describeError(nextError),
            attributes: { role: "alert" },
          }),
          retry,
        );
      } finally {
        loadingNext = false;
      }
    };

    updateStats();
    renderCurrentCard();
  }

  return createPage({
    eyebrow: "Study session",
    title: "One card at a time",
    intro:
      "Correct answers follow your review schedule. Each card uses its own language rules.",
    children: [container],
  });
}
