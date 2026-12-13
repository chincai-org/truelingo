import type { CefrLevel } from "../../../levels";
import type {
  ContentCollection,
  ContentManifestEntry,
  VocabularyLearningItem,
} from "../../../types";

interface CefrWord {
  readonly word: string;
  readonly meanings: readonly string[];
  readonly partOfSpeech?: readonly string[];
  readonly example?: string;
  readonly translation?: string;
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

function optionalString(
  record: RecordValue,
  key: string,
  label: string,
): string | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label}.${key} must be a non-empty string.`);
  }
  return value;
}

function stringList(
  record: RecordValue,
  key: string,
  label: string,
): readonly string[] | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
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

function parseWords(raw: string, level: CefrLevel): readonly CefrWord[] {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(`Could not parse the Russian ${level} vocabulary JSON.`);
  }
  if (!Array.isArray(value)) {
    throw new Error(`Russian ${level} vocabulary must be an array.`);
  }

  return value.map((entry, index): CefrWord => {
    const label = `Russian ${level} word ${index + 1}`;
    if (!isRecord(entry)) {
      throw new Error(`${label} must be an object.`);
    }
    const example = optionalString(entry, "example", label);
    const translation = optionalString(entry, "translation", label);
    if ((example === undefined) !== (translation === undefined)) {
      throw new Error(`${label} must have both an example and a translation.`);
    }
    const partOfSpeech = stringList(entry, "partOfSpeech", label);
    const meanings = stringList(entry, "meanings", label);
    if (meanings === undefined) {
      throw new Error(`${label}.meanings must be a non-empty string array.`);
    }
    return {
      word: requiredString(entry, "word", label),
      meanings,
      ...(partOfSpeech === undefined ? {} : { partOfSpeech }),
      ...(example === undefined ? {} : { example, translation }),
    };
  });
}

/**
 * Converts one CEFR deck into a content collection. The JSON files are frozen
 * snapshots, so array order is the ID order; appending a word must also append
 * its ID rather than re-sorting the file.
 */
export function createCefrCollection(
  raw: string,
  level: CefrLevel,
  entry: ContentManifestEntry,
): ContentCollection<VocabularyLearningItem> {
  if (entry.category !== "vocabulary") {
    throw new Error(`Russian ${level} must use the vocabulary category.`);
  }

  const words = parseWords(raw, level);
  if (entry.itemCount !== undefined && entry.itemCount !== words.length) {
    throw new Error(
      `Russian ${level} item count ${words.length} does not match the manifest item count ${entry.itemCount}.`,
    );
  }

  const items = words.map((word, index): VocabularyLearningItem => {
    const itemId = `ru:vocabulary:${level.toLowerCase()}:${String(index + 1).padStart(4, "0")}`;
    return {
      id: itemId,
      languageId: entry.languageId,
      type: "vocabulary",
      collectionId: entry.id,
      tags: ["vocabulary", "cefr", level.toLowerCase()],
      level,
      source: `cefr:${level}:${word.word}`,
      data: {
        word: word.word,
        meanings: word.meanings,
        ...(word.partOfSpeech === undefined
          ? {}
          : { partOfSpeech: word.partOfSpeech }),
        ...(word.example === undefined || word.translation === undefined
          ? {}
          : {
              examples: [{ text: word.example, translation: word.translation }],
            }),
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
    ...(entry.attribution === undefined
      ? {}
      : { attribution: entry.attribution }),
    ...(entry.license === undefined ? {} : { license: entry.license }),
    items,
  };
}
