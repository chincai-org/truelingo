import type { AppContext } from "../../app-context";
import type { CourseSummary } from "../../courses/service";
import { loadSection } from "../../ui/async-section";
import { el, link } from "../../ui/dom";
import { createPage } from "../../ui/page";

export function progressLabel(summary: CourseSummary): string {
  if (summary.totalLessons === 0) {
    return "No lessons";
  }
  return `${summary.completedLessons} of ${summary.totalLessons} lessons complete`;
}

export function courseHref(courseId: string): string {
  return `#/learn/course/${encodeURIComponent(courseId)}`;
}

export function lessonHref(courseId: string, lessonId: string): string {
  return `${courseHref(courseId)}/lesson/${encodeURIComponent(lessonId)}`;
}

export function createCourseCard(summary: CourseSummary): HTMLElement {
  const { course } = summary;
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
      ? link(courseHref(course.id), "Review course", "button button--secondary")
      : link(
          lessonHref(course.id, summary.nextLesson.lesson.id),
          summary.completedLessons === 0 ? "Start course" : "Continue",
          "button",
        );

  return el("article", { className: "course-card" }, [
    el("p", { className: "eyebrow", text: "Course" }),
    el("h2", { className: "course-card__title", text: course.title }),
    el("p", {
      className: "course-card__description",
      text: course.description,
    }),
    el("p", { className: "course-card__meta", text: progressLabel(summary) }),
    progress,
    el("div", { className: "button-row" }, [
      primary,
      link(
        courseHref(course.id),
        "Course overview",
        "button button--secondary",
      ),
    ]),
  ]);
}

export function createLearnDashboardView(context: AppContext): HTMLElement {
  const list = el("div");

  loadSection({
    container: list,
    loadingText: "Loading courses…",
    load: async () =>
      (await context.courses.summaries()).filter(
        (summary) => summary.course.languageId === context.language.id,
      ),
    render: (summaries) => {
      const grid = el("section", {
        className: "course-grid",
        attributes: { "aria-label": "Courses" },
      });
      for (const summary of summaries) {
        grid.append(createCourseCard(summary));
      }
      return grid;
    },
  });

  return createPage({
    eyebrow: "Learn",
    title: "Structured courses",
    intro:
      "Follow short lessons built from the same learning items as your study sets. Course progress is tracked separately from review scheduling.",
    children: [list],
  });
}
