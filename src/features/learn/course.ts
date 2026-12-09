import type { AppContext } from "../../app-context";
import type { CourseSummary } from "../../courses/service";
import type { CourseSection } from "../../courses/types";
import { loadSection } from "../../ui/async-section";
import { el, link } from "../../ui/dom";
import { createPage } from "../../ui/page";
import { lessonHref, progressLabel } from "./dashboard";

function sectionList(
  summary: CourseSummary,
  section: CourseSection,
): HTMLElement {
  const completed = new Set(summary.completedLessonIds);
  const lessons = el("ol", { className: "lesson-list" });
  for (const lesson of section.lessons) {
    const isComplete = completed.has(lesson.id);
    lessons.append(
      el("li", { className: "lesson-list__item" }, [
        el("div", { className: "lesson-list__copy" }, [
          el("h3", { className: "lesson-list__title", text: lesson.title }),
          el("p", { className: "lesson-list__summary", text: lesson.summary }),
        ]),
        el("div", { className: "lesson-list__actions" }, [
          el("span", {
            className: isComplete
              ? "status-pill status-pill--complete"
              : "status-pill",
            text: isComplete ? "Complete" : "Not started",
          }),
          link(
            lessonHref(summary.course.id, lesson.id),
            isComplete ? "Review" : "Open lesson",
            "button button--small",
          ),
        ]),
      ]),
    );
  }

  return el("section", { className: "course-section" }, [
    el("h2", { className: "course-section__title", text: section.title }),
    ...(section.description === undefined
      ? []
      : [
          el("p", {
            className: "course-section__description",
            text: section.description,
          }),
        ]),
    lessons,
  ]);
}

export function createCourseView(
  context: AppContext,
  courseId: string,
): HTMLElement {
  const body = el("div");

  loadSection({
    container: body,
    loadingText: "Loading course…",
    load: () => context.courses.summary(courseId),
    render: (summary) => {
      if (summary === undefined) {
        return el("section", { className: "panel" }, [
          el("h2", { className: "panel__title", text: "Course not found" }),
          link("#/learn", "Back to courses", "button"),
        ]);
      }

      const progress = el("progress", {
        className: "course-progress",
        attributes: {
          max: String(Math.max(summary.totalLessons, 1)),
          value: String(summary.completedLessons),
          "aria-label": `Course progress: ${progressLabel(summary)}`,
        },
      });
      const primary =
        summary.nextLesson === undefined
          ? undefined
          : link(
              lessonHref(summary.course.id, summary.nextLesson.lesson.id),
              summary.completedLessons === 0
                ? "Start first lesson"
                : "Continue course",
              "button",
            );

      return el("div", { className: "course-detail" }, [
        el("div", { className: "course-detail__header" }, [
          link("#/learn", "← All courses", "text-link"),
          ...(summary.course.level === undefined
            ? []
            : [
                el("p", {
                  className: "eyebrow",
                  text: `${summary.course.level} course`,
                }),
              ]),
          el("h2", {
            className: "course-detail__title",
            text: summary.course.title,
          }),
          el("p", {
            className: "course-detail__description",
            text: summary.course.description,
          }),
          el("p", {
            className: "course-card__meta",
            text: progressLabel(summary),
          }),
          progress,
          ...(primary === undefined
            ? [
                el("p", {
                  className: "study-note",
                  text: "Every lesson in this course is complete.",
                }),
              ]
            : [el("div", { className: "button-row" }, [primary])]),
        ]),
        ...summary.course.sections.map((section) =>
          sectionList(summary, section),
        ),
      ]);
    },
  });

  return createPage({
    eyebrow: "Course",
    title: "Course overview",
    children: [body],
  });
}
