import type { AppContext } from "../../app-context";
import { describeError } from "../../core/errors";
import { createLessonCards } from "../../courses/exercises";
import {
  type CourseLesson,
  type CourseLessonLocation,
  courseLessons,
} from "../../courses/types";
import type { StudySettings } from "../../study/types";
import { DEFAULT_STUDY_SETTINGS } from "../../study/types";
import { loadSection } from "../../ui/async-section";
import { el, link } from "../../ui/dom";
import { createPage } from "../../ui/page";
import { createExerciseCard } from "../study/exercise-card";
import { courseHref, lessonHref } from "./dashboard";

// Lessons always reveal feedback so a learner can read the explanation before
// moving on. Practice never writes SRS progress.
const LESSON_SETTINGS: StudySettings = {
  ...DEFAULT_STUDY_SETTINGS,
  showDefinitionAfterCorrect: true,
};

interface Neighbours {
  readonly previous?: CourseLesson;
  readonly next?: CourseLesson;
}

function neighboursOf(
  course: CourseLessonLocation["course"],
  lessonId: string,
): Neighbours {
  const lessons = courseLessons(course);
  const index = lessons.findIndex((lesson) => lesson.id === lessonId);
  if (index < 0) {
    return {};
  }
  const previous = lessons[index - 1];
  const next = lessons[index + 1];
  return {
    ...(previous === undefined ? {} : { previous }),
    ...(next === undefined ? {} : { next }),
  };
}

function lessonLinks(location: CourseLessonLocation): HTMLElement {
  const neighbours = neighboursOf(location.course, location.lesson.id);
  const links: HTMLElement[] = [
    link(courseHref(location.course.id), "← Course overview", "text-link"),
  ];
  if (neighbours.previous !== undefined) {
    links.push(
      link(
        lessonHref(location.course.id, neighbours.previous.id),
        `Previous: ${neighbours.previous.title}`,
        "button button--secondary",
      ),
    );
  }
  if (neighbours.next !== undefined) {
    links.push(
      link(
        lessonHref(location.course.id, neighbours.next.id),
        `Next: ${neighbours.next.title}`,
        "button",
      ),
    );
  }
  return el("div", { className: "button-row" }, links);
}

export function createLessonView(
  context: AppContext,
  courseId: string,
  lessonId: string,
): HTMLElement {
  const body = el("div");

  loadSection({
    container: body,
    loadingText: "Loading lesson…",
    load: async () => {
      const location = context.courses.findLesson(courseId, lessonId);
      const progress = await context.courses.getProgress(courseId);
      return { location, progress };
    },
    render: ({ location, progress }) => {
      if (location === undefined) {
        return el("section", { className: "panel" }, [
          el("h2", { className: "panel__title", text: "Lesson not found" }),
          link(courseHref(courseId), "Back to course", "button"),
        ]);
      }

      const cards = createLessonCards(
        context.courses.items(location.lesson),
        location.lesson.exerciseType,
      );
      if (cards.length === 0) {
        return el("section", { className: "panel" }, [
          el("h2", {
            className: "panel__title",
            text: "This lesson has no practice cards",
          }),
          link(courseHref(courseId), "Back to course", "button"),
        ]);
      }

      const wasComplete =
        progress?.completedLessons.some(
          (completion) => completion.lessonId === lessonId,
        ) ?? false;
      const results = new Map<number, boolean>();
      let index = 0;

      const live = el("p", {
        className: "visually-hidden",
        attributes: { role: "status", "aria-live": "polite" },
      });
      const progressBar = el("progress", {
        className: "course-progress",
        attributes: {
          max: String(cards.length),
          value: "0",
          "aria-label": "Lesson practice progress",
        },
      });
      const progressLabel = el("strong", {
        text: `0 of ${cards.length} cards answered`,
      });
      const cardRegion = el("div", { className: "lesson-practice" });
      const completion = el("section", {
        className: "panel lesson-complete",
      });
      completion.hidden = true;

      const saveStatus = el("p", {
        className: "muted",
        attributes: { role: "status", "aria-live": "polite" },
      });
      const saveError = el("p", {
        className: "form-error",
        attributes: { role: "alert" },
      });
      saveError.hidden = true;

      const markComplete = async (): Promise<void> => {
        saveError.hidden = true;
        saveStatus.textContent = "Saving lesson completion…";
        try {
          await context.courses.completeLesson(courseId, lessonId);
          saveStatus.textContent = "Lesson completion saved on this device.";
        } catch (error) {
          saveStatus.textContent = "";
          saveError.textContent = `${describeError(error)} Lesson completion was not saved.`;
          saveError.hidden = false;
        }
      };

      const renderCompletion = (): void => {
        const correct = [...results.values()].filter(Boolean).length;
        progressBar.value = cards.length;
        progressBar.setAttribute(
          "aria-label",
          `Lesson practice complete: ${correct} of ${cards.length} correct`,
        );
        progressLabel.textContent = `${correct} of ${cards.length} correct`;
        cardRegion.replaceChildren();

        const retry = el("button", {
          className: "button button--secondary",
          text: "Retry saving completion",
          attributes: { type: "button" },
        });
        retry.hidden = true;
        retry.addEventListener("click", () => {
          retry.hidden = true;
          void markComplete().then(() => {
            if (!saveError.hidden) {
              retry.hidden = false;
            }
          });
        });
        completion.replaceChildren(
          el("p", { className: "eyebrow", text: "Lesson complete" }),
          el("h2", { className: "panel__title", text: location.lesson.title }),
          el("p", {
            className: "panel__text",
            text: `You answered ${correct} of ${cards.length} cards correctly. Practice does not change your review schedule; course completion is tracked separately.`,
          }),
          saveStatus,
          saveError,
          retry,
          lessonLinks(location),
        );
        completion.hidden = false;
        void markComplete().then(() => {
          if (!saveError.hidden) {
            retry.hidden = false;
          }
        });
      };

      const renderCard = (): void => {
        const card = cards[index];
        if (card === undefined) {
          renderCompletion();
          return;
        }

        progressBar.value = index;
        progressLabel.textContent = `Card ${index + 1} of ${cards.length}`;
        const cardElement = createExerciseCard({
          context,
          card,
          index,
          batchSize: cards.length,
          settings: LESSON_SETTINGS,
          onAnswer: (correct) => {
            results.set(index, correct);
            live.textContent = correct
              ? "Correct."
              : "Not quite. The answer is shown.";
            return Promise.resolve();
          },
          onNext: () => {
            index += 1;
            renderCard();
          },
        });
        cardRegion.replaceChildren(cardElement);
        cardElement
          .querySelector<HTMLElement>("input, select, .answer-area button")
          ?.focus();
      };

      renderCard();

      return el("div", { className: "lesson-detail" }, [
        el("div", { className: "lesson-detail__header" }, [
          link(courseHref(courseId), "← Course overview", "text-link"),
          el("p", {
            className: "eyebrow",
            text: `${location.section.title} · ${location.course.title}`,
          }),
          el("h2", {
            className: "lesson-detail__title",
            text: location.lesson.title,
          }),
          el("p", {
            className: "lesson-detail__summary",
            text: location.lesson.summary,
          }),
          el("p", {
            className: "lesson-detail__explanation",
            text: location.lesson.explanation,
          }),
          ...(wasComplete
            ? [
                el("p", {
                  className: "study-note",
                  text: "You completed this lesson before. Reviewing it does not change your course progress.",
                }),
              ]
            : []),
        ]),
        el("section", { className: "lesson-practice-panel" }, [
          el("div", { className: "lesson-practice__meta" }, [
            progressLabel,
            el("span", {
              className: "muted",
              text: wasComplete ? "Completed" : "In progress",
            }),
          ]),
          progressBar,
          live,
          cardRegion,
        ]),
        completion,
      ]);
    },
  });

  return createPage({
    eyebrow: "Lesson",
    title: "Guided practice",
    intro:
      "Work through each card, then finish the lesson. Lesson completion is stored separately from spaced-repetition progress.",
    children: [body],
  });
}
