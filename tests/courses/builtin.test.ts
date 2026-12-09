import { describe, expect, it } from "vitest";
import { loadBuiltinContent } from "../../src/content/builtin";
import { builtinCourses as allCourses } from "../../src/courses/builtin";
import { validateCourses } from "../../src/courses/validation";

/** The Japanese course set; Russian courses have their own test file. */
const builtinCourses = allCourses.filter(
  (course) => course.languageId === "ja",
);

describe("built-in courses", () => {
  it("references only existing Japanese learning items", async () => {
    const { registry, failures } = await loadBuiltinContent();

    expect(failures).toEqual([]);
    expect(validateCourses(allCourses, registry)).toEqual([]);
  });

  it("keeps stable course and lesson identities", () => {
    expect(builtinCourses).toHaveLength(3);
    expect(
      builtinCourses.flatMap((course) =>
        course.sections.flatMap((section) => section.lessons),
      ),
    ).toHaveLength(16);

    const courseIds = builtinCourses.map((course) => course.id);
    expect(new Set(courseIds).size).toBe(courseIds.length);

    const lessonIds = builtinCourses.flatMap((course) =>
      course.sections.flatMap((section) =>
        section.lessons.map((lesson) => lesson.id),
      ),
    );
    expect(new Set(lessonIds).size).toBe(lessonIds.length);
    expect(builtinCourses.every((course) => course.languageId === "ja")).toBe(
      true,
    );
  });

  it("reports missing items instead of silently shortening a lesson", async () => {
    const { registry } = await loadBuiltinContent();
    const [firstCourse] = builtinCourses;
    if (firstCourse === undefined) {
      throw new Error("Expected a built-in course.");
    }
    const firstSection = firstCourse.sections[0];
    const firstLesson = firstSection?.lessons[0];
    if (firstSection === undefined || firstLesson === undefined) {
      throw new Error("Expected a built-in lesson.");
    }

    const broken = [
      {
        ...firstCourse,
        sections: [
          {
            ...firstSection,
            lessons: [
              {
                ...firstLesson,
                itemIds: ["ja:missing:item"],
              },
            ],
          },
        ],
      },
    ];

    expect(validateCourses(broken, registry)).toEqual([
      expect.objectContaining({
        courseId: firstCourse.id,
        lessonId: firstLesson.id,
        itemId: "ja:missing:item",
      }),
    ]);
  });
});
