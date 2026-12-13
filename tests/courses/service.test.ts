import { describe, expect, it } from "vitest";
import {
  type ContentRegistry,
  createContentRegistry,
} from "../../src/content/registry";
import type {
  ContentCollection,
  VocabularyLearningItem,
} from "../../src/content/types";
import { createCourseService } from "../../src/courses/service";
import type { Course } from "../../src/courses/types";
import { createMemoryAdapter } from "../../src/storage/memory";
import { createStudyService } from "../../src/study/service";
import { DEFAULT_STUDY_SETTINGS } from "../../src/study/types";

const NOW = Date.parse("2026-01-01T00:00:00.000Z");

function vocabularyItem(id: string): VocabularyLearningItem {
  return {
    id,
    languageId: "ja",
    type: "vocabulary",
    collectionId: "test-collection",
    tags: [],
    data: {
      word: `word-${id}`,
      reading: `reading-${id}`,
      meanings: [`meaning-${id}`],
    },
  };
}

function content(): ContentRegistry {
  const registry = createContentRegistry();
  const collection: ContentCollection<VocabularyLearningItem> = {
    id: "test-collection",
    languageId: "ja",
    category: "vocabulary",
    name: "Test collection",
    source: "builtin",
    version: "1.0.0",
    items: [
      vocabularyItem("item-1"),
      vocabularyItem("item-2"),
      vocabularyItem("item-3"),
    ],
  };
  registry.register(collection);
  return registry;
}

const course: Course = {
  id: "test-course",
  languageId: "ja",
  title: "Test course",
  description: "A course used by tests.",
  sections: [
    {
      id: "section-1",
      title: "Section one",
      lessons: [
        {
          id: "lesson-1",
          title: "Lesson one",
          summary: "First lesson.",
          explanation: "First explanation.",
          itemIds: ["item-1", "item-2"],
          exerciseType: "typed",
        },
        {
          id: "lesson-2",
          title: "Lesson two",
          summary: "Second lesson.",
          explanation: "Second explanation.",
          itemIds: ["item-3"],
          exerciseType: "typed",
        },
      ],
    },
    {
      id: "section-2",
      title: "Section two",
      lessons: [
        {
          id: "lesson-3",
          title: "Lesson three",
          summary: "Third lesson.",
          explanation: "Third explanation.",
          itemIds: ["item-1", "missing-item"],
          exerciseType: "typed",
        },
      ],
    },
  ],
};

function setup() {
  const storage = createMemoryAdapter();
  const registry = content();
  let now = NOW;
  const courses = createCourseService(storage, registry, [course], {
    now: () => now,
  });
  return {
    storage,
    registry,
    courses,
    advance(days: number) {
      now += days * 86_400_000;
    },
  };
}

describe("course service", () => {
  it("summarizes an untouched course without writing progress", async () => {
    const { courses, storage } = setup();

    const summary = await courses.summary(course.id);

    expect(summary).toMatchObject({
      totalLessons: 3,
      completedLessons: 0,
      completedLessonIds: [],
      completed: false,
    });
    expect(summary?.nextLesson?.lesson.id).toBe("lesson-1");
    expect(await storage.count("courseProgress")).toBe(0);
  });

  it("completes lessons idempotently and advances the next lesson", async () => {
    const { courses, storage, advance } = setup();

    const first = await courses.completeLesson(course.id, "lesson-1");
    expect(first.completedLessons).toHaveLength(1);
    expect(await storage.count("courseProgress")).toBe(1);
    expect(await storage.get("courseProgress", course.id)).toMatchObject({
      sync: { status: "pending", revision: 0 },
    });

    advance(1);
    const repeated = await courses.completeLesson(course.id, "lesson-1");
    expect(repeated.completedLessons).toEqual(first.completedLessons);
    expect(repeated.updatedAt).toBe(first.updatedAt);

    let summary = await courses.summary(course.id);
    expect(summary?.completedLessons).toBe(1);
    expect(summary?.nextLesson?.lesson.id).toBe("lesson-2");

    advance(1);
    await courses.completeLesson(course.id, "lesson-2");
    summary = await courses.summary(course.id);
    expect(summary?.completedLessonIds).toEqual(["lesson-1", "lesson-2"]);
    expect(summary?.nextLesson?.lesson.id).toBe("lesson-3");
  });

  it("marks a course complete only after every lesson", async () => {
    const { courses } = setup();

    for (const lessonId of ["lesson-1", "lesson-2", "lesson-3"]) {
      await courses.completeLesson(course.id, lessonId);
    }

    const summary = await courses.summary(course.id);
    expect(summary?.completed).toBe(true);
    expect(summary?.completedLessons).toBe(3);
    expect(summary?.nextLesson).toBeUndefined();
  });

  it("never writes SRS progress or review history", async () => {
    const { courses, storage } = setup();

    await courses.completeLesson(course.id, "lesson-1");
    await courses.completeLesson(course.id, "lesson-2");

    expect(await storage.count("progress")).toBe(0);
    expect(await storage.count("reviewHistory")).toBe(0);
  });

  it("leaves course progress alone when a study review is recorded", async () => {
    const { storage, registry } = setup();
    const study = createStudyService(storage, registry, {
      now: () => NOW,
      random: () => 0,
    });
    const studySet = await study.create({
      name: "SRS set",
      collectionIds: ["test-collection"],
      settings: DEFAULT_STUDY_SETTINGS,
    });

    await study.review(studySet.id, "item-1", true);

    expect(await storage.count("progress")).toBe(1);
    expect(await storage.count("courseProgress")).toBe(0);
  });

  it("resolves lesson items in course order and skips missing IDs", () => {
    const { courses } = setup();
    const location = courses.findLesson(course.id, "lesson-3");

    if (location === undefined) {
      throw new Error("Expected lesson-3 to exist.");
    }

    expect(courses.items(location.lesson).map((item) => item.id)).toEqual([
      "item-1",
    ]);
  });

  it("returns undefined for unknown courses and rejects unknown lessons", async () => {
    const { courses } = setup();

    expect(await courses.summary("missing-course")).toBeUndefined();
    expect(courses.findLesson(course.id, "missing-lesson")).toBeUndefined();
    await expect(
      courses.completeLesson(course.id, "missing-lesson"),
    ).rejects.toThrow("Lesson not found.");
    await expect(
      courses.completeLesson("missing-course", "lesson-1"),
    ).rejects.toThrow("Course not found.");
  });

  it("lists summaries for every registered course", async () => {
    const { courses } = setup();

    const summaries = await courses.summaries();
    expect(summaries).toHaveLength(1);
    expect(summaries[0]?.course.id).toBe(course.id);
    expect(courses.list()).toEqual([course]);
    expect(courses.get(course.id)).toBe(course);
    expect(courses.get("missing-course")).toBeUndefined();
  });
});
