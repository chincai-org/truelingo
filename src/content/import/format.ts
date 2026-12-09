import { isJsonValue } from "../../core/json";
import type { ContentCollection, VocabularyLearningItem } from "../types";
import {
  type ContentIssue,
  ContentValidationError,
  validateCollection,
} from "../validation";

export const COLLECTION_FILE_FORMAT = "truelingo-collection";
export const COLLECTION_FILE_VERSION = 1;
export const MAX_COLLECTION_IMPORT_BYTES = 10 * 1024 * 1024;

export interface CollectionFile {
  readonly format: typeof COLLECTION_FILE_FORMAT;
  readonly formatVersion: typeof COLLECTION_FILE_VERSION;
  readonly collection: ContentCollection;
}

export class ContentImportError extends Error {
  public readonly issues: readonly ContentIssue[];

  public constructor(issues: readonly ContentIssue[]) {
    const summary = issues
      .slice(0, 3)
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(" ");
    super(`Content import failed. ${summary}`);
    this.name = "ContentImportError";
    this.issues = issues;
  }
}

function invalid(path: string, message: string): never {
  throw new ContentImportError([{ path, message }]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredText(
  record: Record<string, unknown>,
  key: string,
  path: string,
): string {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    return invalid(`${path}.${key}`, "must be a non-empty string.");
  }
  return value;
}

function rethrowValidation(error: unknown): never {
  if (error instanceof ContentValidationError) {
    throw new ContentImportError(error.issues);
  }
  throw error;
}

function normalizeImported(collection: ContentCollection): ContentCollection {
  return { ...collection, source: "imported" };
}

function parseNativeCollection(
  value: unknown,
  knownMediaPaths: ReadonlySet<string>,
): ContentCollection {
  const envelope = isRecord(value)
    ? value
    : invalid("File", "must be an object.");

  if (envelope.format !== undefined) {
    if (envelope.format !== COLLECTION_FILE_FORMAT) {
      return invalid("File.format", `must be "${COLLECTION_FILE_FORMAT}".`);
    }
    if (envelope.formatVersion !== COLLECTION_FILE_VERSION) {
      return invalid(
        "File.formatVersion",
        `must be ${COLLECTION_FILE_VERSION}.`,
      );
    }
    if (!("collection" in envelope)) {
      return invalid("File.collection", "is required.");
    }
    try {
      return normalizeImported(
        validateCollection(envelope.collection, {
          knownMediaPaths,
        }),
      );
    } catch (error) {
      return rethrowValidation(error);
    }
  }

  if (!("items" in envelope)) {
    return invalid(
      "File.format",
      `must be "${COLLECTION_FILE_FORMAT}" or a bare content collection.`,
    );
  }
  try {
    return normalizeImported(validateCollection(envelope, { knownMediaPaths }));
  } catch (error) {
    return rethrowValidation(error);
  }
}

function slug(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .slice(0, 80);
}

function hashText(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function legacyId(uniqueId: string): string {
  const readable = slug(uniqueId);
  const suffix = hashText(uniqueId);
  return `truekana-${readable.length === 0 ? "deck" : readable}-${suffix}`;
}

function legacyLevel(uniqueId: string, name: string): string | undefined {
  const match = /\bN([1-5])\b/u.exec(`${uniqueId} ${name}`);
  return match === null ? undefined : `N${match[1] ?? ""}`;
}

/**
 * Converts the original TrueKana deck shape ({ uniqueId, name, cards }) into a
 * vocabulary collection. Every alternate reading and the original meaning is
 * retained. IDs are derived from the deck identity, so reimporting the same
 * deck targets the same collection instead of creating random duplicates.
 */
function parseLegacyDeck(value: Record<string, unknown>): ContentCollection {
  const uniqueId = requiredText(value, "uniqueId", "Deck");
  const name = requiredText(value, "name", "Deck");
  const cards = value.cards;
  if (!Array.isArray(cards) || cards.length === 0) {
    return invalid("Deck.cards", "must contain at least one card.");
  }

  const collectionId = legacyId(uniqueId);
  const level = legacyLevel(uniqueId, name);
  const items: VocabularyLearningItem[] = cards.map((card, index) => {
    const path = `Deck.cards[${index}]`;
    if (!isRecord(card)) {
      return invalid(path, "must be an object.");
    }
    const question = requiredText(card, "question", path);
    const meaning = requiredText(card, "meaning", path);
    const rawAnswer = card.answer;
    const answer =
      typeof rawAnswer === "string"
        ? [rawAnswer]
        : Array.isArray(rawAnswer)
          ? rawAnswer
          : invalid(`${path}.answer`, "must be a string or an array.");
    if (answer.length === 0) {
      return invalid(`${path}.answer`, "must contain at least one reading.");
    }
    const readings = answer.map((reading, readingIndex) => {
      if (typeof reading !== "string" || reading.trim().length === 0) {
        return invalid(
          `${path}.answer[${readingIndex}]`,
          "must be a non-empty string.",
        );
      }
      return reading;
    });
    const primary = readings[0];
    if (primary === undefined) {
      return invalid(`${path}.answer`, "must contain at least one reading.");
    }

    const itemId = `${collectionId}:item:${String(index + 1).padStart(4, "0")}`;
    return {
      id: itemId,
      languageId: "ja",
      type: "vocabulary",
      collectionId,
      tags: ["imported", "truekana", "reading"],
      ...(level === undefined ? {} : { level }),
      source: `truekana:${uniqueId}:${index + 1}`,
      data: {
        word: question,
        reading: primary,
        readings,
        meanings: [meaning],
      },
    };
  });

  const metadata = Object.fromEntries(
    Object.entries(value).filter(([key]) => key !== "cards"),
  );
  if (!isJsonValue(metadata)) {
    return invalid("Deck", "must contain only JSON-compatible metadata.");
  }

  try {
    return validateCollection({
      id: collectionId,
      languageId: "ja",
      category: "vocabulary",
      name,
      description: "Converted from a TrueKana-format deck.",
      source: "imported",
      version: "1.0.0",
      attribution: "Converted from a TrueKana-format deck.",
      metadata,
      items,
    });
  } catch (error) {
    return rethrowValidation(error);
  }
}

export function parseCollectionFile(
  input: unknown,
  options: { readonly knownMediaPaths?: ReadonlySet<string> } = {},
): ContentCollection {
  if (!isRecord(input)) {
    return invalid("File", "must be a JSON object.");
  }
  if (
    input.format === undefined &&
    Array.isArray(input.cards) &&
    input.uniqueId !== undefined
  ) {
    return parseLegacyDeck(input);
  }
  return parseNativeCollection(
    input,
    options.knownMediaPaths ?? new Set<string>(),
  );
}

export function parseCollectionText(
  text: string,
  options: { readonly knownMediaPaths?: ReadonlySet<string> } = {},
): ContentCollection {
  if (new TextEncoder().encode(text).byteLength > MAX_COLLECTION_IMPORT_BYTES) {
    return invalid(
      "File",
      `exceeds the ${MAX_COLLECTION_IMPORT_BYTES}-byte limit.`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    return invalid("File", "is not valid JSON.");
  }

  return parseCollectionFile(parsed, options);
}

export function serializeCollectionFile(collection: ContentCollection): string {
  const envelope: CollectionFile = {
    format: COLLECTION_FILE_FORMAT,
    formatVersion: COLLECTION_FILE_VERSION,
    collection: { ...collection, source: "imported" },
  };
  return `${JSON.stringify(envelope, null, 2)}\n`;
}
