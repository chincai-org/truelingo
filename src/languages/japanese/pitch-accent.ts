import type { PitchAccentFormat } from "../types";

const PITCH_PATTERN = /^[HL]+$/u;

/**
 * Parses content-supplied Japanese pitch-accent notation such as "LHL".
 * Nothing is generated: an unrecognised value is returned as-is by the caller.
 */
export function parseJapanesePitchAccent(
  value: string | undefined,
): PitchAccentFormat | undefined {
  const compact = value
    ?.trim()
    .toUpperCase()
    .replace(/[\s,、・-]+/gu, "");
  if (compact === undefined || compact.length === 0) {
    return undefined;
  }
  if (!PITCH_PATTERN.test(compact)) {
    return undefined;
  }

  const morae = [...compact] as ("H" | "L")[];
  const words = morae.map((mora) => (mora === "H" ? "high" : "low"));
  return {
    morae,
    description: `${words.join("–")} (${morae.length} ${
      morae.length === 1 ? "mora" : "morae"
    })`,
  };
}
