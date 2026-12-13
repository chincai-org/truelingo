import type { ContentRegistry } from "../content/registry";
import type { ContentItem } from "../content/types";
import { pendingSyncMetadata } from "../storage/sync";
import type { CourseProgressRecord, StorageAdapter } from "../storage/types";
import {
  type Course,
  type CourseLesson,
  type CourseLessonLocation,
  courseLessons,
  findCourseLesson,
} from "./types";

export interface CourseSummary {
  readonly course: Course;
  readonly totalLessons: number;
  readonly completedLessons: number;
  readonly completedLessonIds: readonly string[];
  readonly completed: boolean;
  readonly nextLesson?: CourseLessonLocation;
}

export interface CourseService {
  list(): readonly Course[];
  get(courseId: string): Course | undefined;
  findLesson(
    courseId: string,
    lessonId: string,
  ): CourseLessonLocation | undefined;
  items(lesson: CourseLesson): readonly ContentItem[];
  getProgress(courseId: string): Promise<CourseProgressRecord | undefined>;
  completeLesson(
    courseId: string,
    lessonId: string,
  ): Promise<CourseProgressRecord>;
  summary(courseId: string): Promise<CourseSummary | undefined>;
  summaries(): Promise<readonly CourseSummary[]>;
}

export interface CourseServiceOptions {
  readonly now?: () => number;
}

function completedLessonIds(
  progress: CourseProgressRecord | undefined,
): ReadonlySet<string> {
  return new Set(
    (progress?.completedLessons ?? []).map((lesson) => lesson.lessonId),
  );
}

function nextLesson(
  course: Course,
  completed: ReadonlySet<string>,
): CourseLessonLocation | undefined {
  for (const section of course.sections) {
    for (const lesson of section.lessons) {
      if (!completed.has(lesson.id)) {
        return { course, section, lesson };
      }
    }
  }
  return undefined;
}

export function createCourseService(
  storage: StorageAdapter,
  content: ContentRegistry,
  courses: readonly Course[],
  options: CourseServiceOptions = {},
): CourseService {
  const now = options.now ?? Date.now;
  const byId = new Map(courses.map((course) => [course.id, course]));

  const requireCourse = (courseId: string): Course => {
    const course = byId.get(courseId);
    if (course === undefined) {
      throw new Error("Course not found.");
    }
    return course;
  };

  const summaryOf = (
    course: Course,
    progress: CourseProgressRecord | undefined,
  ): CourseSummary => {
    const lessons = courseLessons(course);
    const completed = completedLessonIds(progress);
    const completedIds = lessons
      .filter((lesson) => completed.has(lesson.id))
      .map((lesson) => lesson.id);
    const next = nextLesson(course, completed);
    return {
      course,
      totalLessons: lessons.length,
      completedLessons: completedIds.length,
      completedLessonIds: completedIds,
      completed: next === undefined,
      ...(next === undefined ? {} : { nextLesson: next }),
    };
  };

  return {
    list() {
      return courses;
    },

    get(courseId) {
      return byId.get(courseId);
    },

    findLesson(courseId, lessonId) {
      const course = byId.get(courseId);
      return course === undefined
        ? undefined
        : findCourseLesson(course, lessonId);
    },

    items(lesson) {
      const result: ContentItem[] = [];
      for (const itemId of lesson.itemIds) {
        const item = content.getItem(itemId);
        if (item !== undefined) {
          result.push(item);
        }
      }
      return result;
    },

    getProgress(courseId) {
      return storage.get("courseProgress", courseId);
    },

    async completeLesson(courseId, lessonId) {
      const course = requireCourse(courseId);
      if (findCourseLesson(course, lessonId) === undefined) {
        throw new Error("Lesson not found.");
      }

      const timestamp = new Date(now()).toISOString();
      const existing = await storage.get("courseProgress", courseId);
      if (
        existing?.completedLessons.some(
          (lesson) => lesson.lessonId === lessonId,
        )
      ) {
        return existing;
      }

      const progress: CourseProgressRecord = {
        id: courseId,
        courseId,
        completedLessons: [
          ...(existing?.completedLessons ?? []),
          { lessonId, completedAt: timestamp },
        ],
        sync: pendingSyncMetadata(existing?.sync),
        updatedAt: timestamp,
      };
      await storage.put("courseProgress", progress);
      return progress;
    },

    async summary(courseId) {
      const course = byId.get(courseId);
      if (course === undefined) {
        return undefined;
      }
      return summaryOf(course, await storage.get("courseProgress", courseId));
    },

    async summaries() {
      const records = await storage.getAll("courseProgress");
      const progressByCourse = new Map(
        records.map((record) => [record.courseId, record]),
      );
      return courses.map((course) =>
        summaryOf(course, progressByCourse.get(course.id)),
      );
    },
  };
}
