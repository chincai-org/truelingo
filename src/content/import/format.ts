import type { ContentCollection } from "../types";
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

export function parseCollectionFile(
  input: unknown,
  options: { readonly knownMediaPaths?: ReadonlySet<string> } = {},
): ContentCollection {
  if (!isRecord(input)) {
    return invalid("File", "must be a JSON object.");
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
