import type { ContentCollection } from "./types";

/**
 * Level presentation metadata. This is display data only: scheduling, content
 * IDs, and progress never depend on it.
 *
 * Two frameworks are supported because learners measure progress differently
 * per language: JLPT for Japanese, CEFR for Russian and other European
 * languages. The learning engine treats both as opaque labels.
 */
export const JLPT_LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;

export type JlptLevel = (typeof JLPT_LEVELS)[number];

/** CEFR bands from the Council of Europe framework. */
export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export type CefrLevel = (typeof CEFR_LEVELS)[number];

export type ProficiencyLevel = JlptLevel | CefrLevel;

export type ProficiencyFramework = "JLPT" | "CEFR";

export interface LevelMeta {
  readonly level: ProficiencyLevel;
  readonly framework: ProficiencyFramework;
  readonly detail: string;
  readonly description: string;
  readonly order: number;
}

/** @deprecated Use `LevelMeta`; the shape is shared by both frameworks. */
export type JlptLevelMeta = LevelMeta;

/** @deprecated Use `LevelMeta`; the shape is shared by both frameworks. */
export type CefrLevelMeta = LevelMeta;

export const JLPT_LEVEL_META: Readonly<Record<JlptLevel, LevelMeta>> = {
  N5: {
    level: "N5",
    framework: "JLPT",
    detail: "Beginner",
    description: "Everyday words and kana readings.",
    order: 1,
  },
  N4: {
    level: "N4",
    framework: "JLPT",
    detail: "Elementary",
    description: "Common vocabulary for daily situations.",
    order: 2,
  },
  N3: {
    level: "N3",
    framework: "JLPT",
    detail: "Intermediate",
    description: "Broader reading practice for familiar topics.",
    order: 3,
  },
  N2: {
    level: "N2",
    framework: "JLPT",
    detail: "Upper intermediate",
    description: "Newspaper and workplace vocabulary.",
    order: 4,
  },
  N1: {
    level: "N1",
    framework: "JLPT",
    detail: "Advanced",
    description: "Dense, abstract, and literary vocabulary.",
    order: 5,
  },
};

export const CEFR_LEVEL_META: Readonly<Record<CefrLevel, LevelMeta>> = {
  A1: {
    level: "A1",
    framework: "CEFR",
    detail: "Beginner",
    description:
      "First words, the alphabet, and simple present-tense sentences.",
    order: 1,
  },
  A2: {
    level: "A2",
    framework: "CEFR",
    detail: "Elementary",
    description: "Everyday situations, past and future, and the basic cases.",
    order: 2,
  },
  B1: {
    level: "B1",
    framework: "CEFR",
    detail: "Intermediate",
    description: "Connected speech about work, study, and opinions.",
    order: 3,
  },
  B2: {
    level: "B2",
    framework: "CEFR",
    detail: "Upper intermediate",
    description: "Abstract topics, news, and fluent discussion.",
    order: 4,
  },
  C1: {
    level: "C1",
    framework: "CEFR",
    detail: "Advanced",
    description: "Complex texts, nuance, and idiomatic expression.",
    order: 5,
  },
  C2: {
    level: "C2",
    framework: "CEFR",
    detail: "Mastery",
    description: "Near-native range and precision.",
    order: 6,
  },
};

export function isJlptLevel(value: string | undefined): value is JlptLevel {
  return (JLPT_LEVELS as readonly string[]).includes(value ?? "");
}

export function isCefrLevel(value: string | undefined): value is CefrLevel {
  return (CEFR_LEVELS as readonly string[]).includes(value ?? "");
}

export function jlptLevelMeta(
  value: string | undefined,
): LevelMeta | undefined {
  return isJlptLevel(value) ? JLPT_LEVEL_META[value] : undefined;
}

export function cefrLevelMeta(
  value: string | undefined,
): LevelMeta | undefined {
  return isCefrLevel(value) ? CEFR_LEVEL_META[value] : undefined;
}

/**
 * Resolves a level label from either supported framework. Unrecognised labels
 * return `undefined`, so a bad import cannot claim a framework it does not
 * belong to.
 */
export function levelMeta(value: string | undefined): LevelMeta | undefined {
  return jlptLevelMeta(value) ?? cefrLevelMeta(value);
}

/**
 * Returns a level only when every levelled item in the collection shares it.
 * Mixed or unlevelled collections deliberately return `undefined`.
 */
export function collectionLevel(
  collection: ContentCollection,
): string | undefined {
  const levels = new Set<string>();
  for (const item of collection.items) {
    if (item.level !== undefined && item.level.trim().length > 0) {
      levels.add(item.level);
    }
  }
  if (levels.size !== 1) {
    return undefined;
  }
  return levels.values().next().value as string;
}
