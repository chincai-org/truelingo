import type { ContentCollection } from "./types";

/**
 * JLPT level presentation metadata. This is display data only: scheduling,
 * content IDs, and progress never depend on it.
 */
export const JLPT_LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;

export type JlptLevel = (typeof JLPT_LEVELS)[number];

export interface JlptLevelMeta {
  readonly level: JlptLevel;
  readonly detail: string;
  readonly description: string;
  readonly order: number;
}

export const JLPT_LEVEL_META: Readonly<Record<JlptLevel, JlptLevelMeta>> = {
  N5: {
    level: "N5",
    detail: "Beginner",
    description: "Everyday words and kana readings.",
    order: 1,
  },
  N4: {
    level: "N4",
    detail: "Elementary",
    description: "Common vocabulary for daily situations.",
    order: 2,
  },
  N3: {
    level: "N3",
    detail: "Intermediate",
    description: "Broader reading practice for familiar topics.",
    order: 3,
  },
  N2: {
    level: "N2",
    detail: "Upper intermediate",
    description: "Newspaper and workplace vocabulary.",
    order: 4,
  },
  N1: {
    level: "N1",
    detail: "Advanced",
    description: "Dense, abstract, and literary vocabulary.",
    order: 5,
  },
};

export function isJlptLevel(value: string | undefined): value is JlptLevel {
  return (JLPT_LEVELS as readonly string[]).includes(value ?? "");
}

export function jlptLevelMeta(
  value: string | undefined,
): JlptLevelMeta | undefined {
  return isJlptLevel(value) ? JLPT_LEVEL_META[value] : undefined;
}

const JLPT_COLLECTION_LEVELS: Readonly<Record<string, JlptLevel>> = {
  "jlpt-n5": "N5",
  "jlpt-n4": "N4",
  "jlpt-n3": "N3",
  "jlpt-n2": "N2",
  "jlpt-n1": "N1",
};

/**
 * Level for a built-in JLPT deck. Manifest metadata alone is enough for
 * dashboard cards, so the deck does not have to be loaded first.
 */
export function jlptLevelForCollectionId(
  collectionId: string,
): JlptLevel | undefined {
  return JLPT_COLLECTION_LEVELS[collectionId];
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
