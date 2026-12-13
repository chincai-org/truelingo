import type {
  ContentCollection,
  ContentManifestEntry,
  VocabularyLearningItem,
} from "../../types";
import type { JlptLevel } from "./meta";

interface JlptWord {
  readonly word: string;
  readonly readings: readonly string[];
  readonly meanings: readonly string[];
}

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(
  record: RecordValue,
  key: string,
  label: string,
): string {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label}.${key} must be a non-empty string.`);
  }
  return value;
}

function stringList(
  record: RecordValue,
  key: string,
  label: string,
): readonly string[] {
  const value = record[key];
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.some(
      (entry) => typeof entry !== "string" || entry.trim().length === 0,
    )
  ) {
    throw new Error(`${label}.${key} must be a non-empty string array.`);
  }
  return value as readonly string[];
}

function parseWords(raw: string, level: JlptLevel): readonly JlptWord[] {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(`Could not parse the JLPT ${level} JSON data.`);
  }
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`JLPT ${level} data must be a non-empty array.`);
  }

  return value.map((entry, index): JlptWord => {
    const label = `JLPT ${level} word ${index + 1}`;
    if (!isRecord(entry)) {
      throw new Error(`${label} must be an object.`);
    }
    return {
      word: requiredString(entry, "word", label),
      readings: stringList(entry, "readings", label),
      meanings: stringList(entry, "meanings", label),
    };
  });
}

/**
 * Converts one JLPT word list into a content collection. Array order is the ID
 * order, so the card IDs match the original `${level}_${position}` IDs and
 * migrated progress can keep referencing them. Appending a word keeps every
 * earlier ID stable.
 */
export function createJlptCollection(
  raw: string,
  level: JlptLevel,
  entry: ContentManifestEntry,
): ContentCollection<VocabularyLearningItem> {
  if (entry.category !== "vocabulary") {
    throw new Error(`JLPT ${level} must use the vocabulary category.`);
  }

  const words = parseWords(raw, level);
  if (entry.itemCount !== undefined && entry.itemCount !== words.length) {
    throw new Error(
      `JLPT ${level} item count ${words.length} does not match the manifest item count ${entry.itemCount}.`,
    );
  }

  const items = words.map((word, index): VocabularyLearningItem => {
    const itemId = `${level.toLowerCase()}_${String(index + 1).padStart(4, "0")}`;
    const primaryReading = word.readings[0];
    if (primaryReading === undefined) {
      throw new Error(`JLPT ${level} word ${index + 1} has no reading.`);
    }

    return {
      id: itemId,
      languageId: entry.languageId,
      type: "vocabulary",
      collectionId: entry.id,
      tags: ["jlpt", level.toLowerCase(), "reading"],
      level,
      source: `jlpt:${entry.id}:${itemId}`,
      data: {
        word: word.word,
        reading: primaryReading,
        readings: word.readings,
        meanings: word.meanings,
      },
    };
  });

  return {
    id: entry.id,
    languageId: entry.languageId,
    category: entry.category,
    name: entry.name,
    ...(entry.description === undefined
      ? {}
      : { description: entry.description }),
    source: "builtin",
    version: entry.version,
    attribution: "JLPT vocabulary from the original reading-quiz dataset.",
    items,
  };
}
