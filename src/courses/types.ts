import type { ExerciseType } from "../study/exercises/types";

export interface CourseLesson {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly explanation: string;
  /** Stable learning item IDs. Lessons never duplicate item content. */
  readonly itemIds: readonly string[];
  readonly exerciseType?: ExerciseType;
}

export interface CourseSection {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly lessons: readonly CourseLesson[];
}

export interface Course {
  readonly id: string;
  readonly languageId: string;
  readonly title: string;
  readonly description: string;
  readonly level?: string;
  readonly sections: readonly CourseSection[];
}

export interface CourseLessonLocation {
  readonly course: Course;
  readonly section: CourseSection;
  readonly lesson: CourseLesson;
}

export function courseLessons(course: Course): readonly CourseLesson[] {
  return course.sections.flatMap((section) => section.lessons);
}

export function findCourseLesson(
  course: Course,
  lessonId: string,
): CourseLessonLocation | undefined {
  for (const section of course.sections) {
    const lesson = section.lessons.find((entry) => entry.id === lessonId);
    if (lesson !== undefined) {
      return { course, section, lesson };
    }
  }
  return undefined;
}
