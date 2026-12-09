import { describe, expect, it } from "vitest";
import { japaneseLanguage } from "../../src/languages/japanese";
import { parseJapanesePitchAccent } from "../../src/languages/japanese/pitch-accent";

describe("Japanese pitch accent", () => {
  it("parses content notation into a contour", () => {
    expect(parseJapanesePitchAccent("LHL")).toEqual({
      morae: ["L", "H", "L"],
      description: "low–high–low (3 morae)",
    });
  });

  it("accepts lowercase and spaced notation", () => {
    expect(parseJapanesePitchAccent(" l h ")).toEqual({
      morae: ["L", "H"],
      description: "low–high (2 morae)",
    });
  });

  it("rejects unknown notation instead of inventing a contour", () => {
    expect(parseJapanesePitchAccent(undefined)).toBeUndefined();
    expect(parseJapanesePitchAccent("")).toBeUndefined();
    expect(parseJapanesePitchAccent("1")).toBeUndefined();
    expect(parseJapanesePitchAccent("H?L")).toBeUndefined();
  });

  it("is exposed through the Japanese language module only", () => {
    expect(japaneseLanguage.formatPitchAccent?.("HL")).toEqual({
      morae: ["H", "L"],
      description: "high–low (2 morae)",
    });
  });
});
