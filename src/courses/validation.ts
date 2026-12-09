import type { ContentRegistry } from "../content/registry";
import { type Course, courseLessons } from "./types";

export interface CourseProblem {
  readonly courseId: string;
  readonly lessonId?: string;
  readonly itemId?: string;
  readonly message: string;
}

/**
 * Built-in courses reference shared learning items. Validation runs in tests
 * and at startup so a renamed or missing item cannot silently shorten a
 * lesson.
 */
export function validateCourses(
  courses: readonly Course[],
  content: ContentRegistry,
): CourseProblem[] {
  const problems: CourseProblem[] = [];
  const courseIds = new Set<string>();
  const lessonIds = new Set<string>();

  for (const course of courses) {
    if (courseIds.has(course.id)) {
      problems.push({
        courseId: course.id,
        message: `Course ID "${course.id}" is duplicated.`,
      });
    }
    courseIds.add(course.id);

    if (course.sections.length === 0) {
      problems.push({
        courseId: course.id,
        message: "A course must contain at least one section.",
      });
    }

    for (const section of course.sections) {
      if (section.lessons.length === 0) {
        problems.push({
          courseId: course.id,
          message: `Section "${section.id}" must contain at least one lesson.`,
        });
      }
    }

    for (const lesson of courseLessons(course)) {
      if (lessonIds.has(lesson.id)) {
        problems.push({
          courseId: course.id,
          lessonId: lesson.id,
          message: `Lesson ID "${lesson.id}" is duplicated.`,
        });
      }
      lessonIds.add(lesson.id);

      if (lesson.itemIds.length === 0) {
        problems.push({
          courseId: course.id,
          lessonId: lesson.id,
          message: "A lesson must reference at least one learning item.",
        });
      }

      for (const itemId of lesson.itemIds) {
        const item = content.getItem(itemId);
        if (item === undefined) {
          problems.push({
            courseId: course.id,
            lessonId: lesson.id,
            itemId,
            message: `Learning item "${itemId}" is missing.`,
          });
          continue;
        }
        if (item.languageId !== course.languageId) {
          problems.push({
            courseId: course.id,
            lessonId: lesson.id,
            itemId,
            message: `Learning item "${itemId}" belongs to language "${item.languageId}" instead of "${course.languageId}".`,
          });
        }
      }
    }
  }

  return problems;
}
