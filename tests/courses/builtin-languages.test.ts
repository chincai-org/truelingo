import { describe, expect, it } from "vitest";
import { loadBuiltinContent } from "../../src/content/builtin";
import { builtinCourses } from "../../src/courses/builtin";
import { validateCourses } from "../../src/courses/validation";

describe("built-in courses", () => {
  it("passes validation for every language", async () => {
    const result = await loadBuiltinContent();
    expect(validateCourses(builtinCourses, result.registry)).toEqual([]);
  });

  it("ships two Russian courses", () => {
    expect(
      builtinCourses
        .filter((course) => course.languageId === "ru")
        .map((c) => c.id),
    ).toEqual(["ru-alphabet-starter", "ru-everyday-basics"]);
  });
});
