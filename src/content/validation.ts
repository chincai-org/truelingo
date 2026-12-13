import { isJsonValue } from "../core/json";
import {
  CONJUGATION_WORD_CLASSES,
  CONTENT_CATEGORIES,
  CONTENT_ITEM_TYPES,
  CONTENT_MANIFEST_VERSION,
  type ContentCategory,
  type ContentCollection,
  type ContentItemType,
  type ContentManifest,
  type ContentManifestEntry,
  type GrammarExample,
  KANA_GROUPS,
  type KanjiExample,
  type MediaReference,
  type SentenceBlank,
  type VocabularyExample,
} from "./types";

export interface ContentIssue {
  readonly path: string;
  readonly message: string;
}

export class ContentValidationError extends Error {
  public readonly issues: readonly ContentIssue[];

  public constructor(issues: readonly ContentIssue[]) {
    const summary = issues
      .slice(0, 3)
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(" ");
    const remainder =
      issues.length > 3 ? ` (${issues.length - 3} more issue(s))` : "";
    super(`Content validation failed. ${summary}${remainder}`);
    this.name = "ContentValidationError";
    this.issues = issues;
  }
}

export interface CollectionValidationOptions {
  readonly manifestEntry?: ContentManifestEntry;
  readonly knownMediaPaths?: ReadonlySet<string>;
}

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function recordOf(
  value: unknown,
  path: string,
  issues: ContentIssue[],
): RecordValue | undefined {
  if (!isRecord(value)) {
    issues.push({ path, message: "must be an object." });
    return undefined;
  }
  return value;
}

function requiredString(
  record: RecordValue,
  key: string,
  path: string,
  issues: ContentIssue[],
): string {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    issues.push({
      path: `${path}.${key}`,
      message: "must be a non-empty string.",
    });
    return "";
  }
  return value;
}

function optionalString(
  record: RecordValue,
  key: string,
  path: string,
  issues: ContentIssue[],
): string | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    issues.push({
      path: `${path}.${key}`,
      message: "must be a non-empty string when provided.",
    });
    return undefined;
  }
  return value;
}

function stringArray(
  record: RecordValue,
  key: string,
  path: string,
  issues: ContentIssue[],
  options: { readonly required?: boolean; readonly nonEmpty?: boolean } = {},
): string[] {
  const value = record[key];
  if (value === undefined && options.required !== true) {
    return [];
  }
  if (!Array.isArray(value)) {
    issues.push({
      path: `${path}.${key}`,
      message: "must be an array of non-empty strings.",
    });
    return [];
  }

  const result: string[] = [];
  value.forEach((entry, index) => {
    if (typeof entry !== "string" || entry.trim().length === 0) {
      issues.push({
        path: `${path}.${key}[${index}]`,
        message: "must be a non-empty string.",
      });
      return;
    }
    result.push(entry);
  });

  if (options.nonEmpty === true && result.length === 0) {
    issues.push({
      path: `${path}.${key}`,
      message: "must contain at least one value.",
    });
  }

  return result;
}

function optionalMetadata(
  record: RecordValue,
  key: string,
  path: string,
  issues: ContentIssue[],
): RecordValue | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (!isRecord(value)) {
    issues.push({
      path: `${path}.${key}`,
      message: "must be an object when provided.",
    });
    return undefined;
  }
  if (!isJsonValue(value)) {
    issues.push({
      path: `${path}.${key}`,
      message: "must contain only JSON-compatible values.",
    });
    return undefined;
  }
  return value;
}

function optionalNumber(
  record: RecordValue,
  key: string,
  path: string,
  issues: ContentIssue[],
  options: { readonly integer?: boolean; readonly minimum?: number } = {},
): number | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    issues.push({
      path: `${path}.${key}`,
      message: "must be a finite number when provided.",
    });
    return undefined;
  }
  if (options.integer === true && !Number.isInteger(value)) {
    issues.push({ path: `${path}.${key}`, message: "must be an integer." });
    return undefined;
  }
  if (options.minimum !== undefined && value < options.minimum) {
    issues.push({
      path: `${path}.${key}`,
      message: `must be greater than or equal to ${options.minimum}.`,
    });
    return undefined;
  }
  return value;
}

function requiredNumber(
  record: RecordValue,
  key: string,
  path: string,
  issues: ContentIssue[],
  options: { readonly integer?: boolean; readonly minimum?: number } = {},
): number | undefined {
  if (record[key] === undefined) {
    issues.push({ path: `${path}.${key}`, message: "is required." });
    return undefined;
  }
  return optionalNumber(record, key, path, issues, options);
}

const CONTENT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/u;

/**
 * IDs become IndexedDB keys and DOM fragment values. Keep them ASCII, short,
 * and free of path separators and whitespace.
 */
export function isSafeContentId(value: string): boolean {
  return CONTENT_ID_PATTERN.test(value);
}

function isContentCategory(value: unknown): value is ContentCategory {
  return (
    typeof value === "string" &&
    (CONTENT_CATEGORIES as readonly string[]).includes(value)
  );
}

function isContentItemType(value: unknown): value is ContentItemType {
  return (
    typeof value === "string" &&
    (CONTENT_ITEM_TYPES as readonly string[]).includes(value)
  );
}

const MAX_PATH_DECODE_PASSES = 3;

function hasControlCharacter(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint <= 0x1f || codePoint === 0x7f) {
      return true;
    }
  }
  return false;
}

function isSafePathText(value: string): boolean {
  if (value.length === 0 || value.startsWith("/") || value.includes("\\")) {
    return false;
  }
  if (value.includes(":") || value.includes("?") || value.includes("#")) {
    return false;
  }
  if (hasControlCharacter(value)) {
    return false;
  }
  return value
    .split("/")
    .every(
      (segment) => segment.length > 0 && segment !== "." && segment !== "..",
    );
}

/**
 * Rejects absolute paths, traversal, URL-like values, and percent-encoded
 * variants of them. Content paths are always relative to the content root and
 * use forward slashes.
 */
export function isSafeContentPath(value: string): boolean {
  let decoded = value;

  for (let pass = 0; pass < MAX_PATH_DECODE_PASSES; pass += 1) {
    if (/%2f|%5c/i.test(decoded)) {
      return false;
    }
    if (!isSafePathText(decoded)) {
      return false;
    }

    let next: string;
    try {
      next = decodeURIComponent(decoded);
    } catch {
      return false;
    }

    if (next === decoded) {
      return true;
    }
    decoded = next;
  }

  return false;
}

function parseManifestEntry(
  value: unknown,
  path: string,
  issues: ContentIssue[],
): ContentManifestEntry | undefined {
  const record = recordOf(value, path, issues);
  if (record === undefined) {
    return undefined;
  }

  const id = requiredString(record, "id", path, issues);
  const languageId = requiredString(record, "languageId", path, issues);
  const name = requiredString(record, "name", path, issues);
  const version = requiredString(record, "version", path, issues);
  const contentPath = requiredString(record, "contentPath", path, issues);
  if (id.length > 0 && !isSafeContentId(id)) {
    issues.push({
      path: `${path}.id`,
      message: "must be a safe content ID.",
    });
  }
  const category = record.category;
  if (!isContentCategory(category)) {
    issues.push({
      path: `${path}.category`,
      message: `must be one of: ${CONTENT_CATEGORIES.join(", ")}.`,
    });
  }
  if (contentPath.length > 0 && !isSafeContentPath(contentPath)) {
    issues.push({
      path: `${path}.contentPath`,
      message: "must be a safe relative path without traversal.",
    });
  }
  const description = optionalString(record, "description", path, issues);
  const attribution = optionalString(record, "attribution", path, issues);
  const license = optionalString(record, "license", path, issues);
  const level = optionalString(record, "level", path, issues);
  const itemCount = optionalNumber(record, "itemCount", path, issues, {
    integer: true,
    minimum: 0,
  });

  if (!isContentCategory(category)) {
    return undefined;
  }

  return {
    id,
    languageId,
    category,
    name,
    version,
    contentPath,
    ...(description === undefined ? {} : { description }),
    ...(attribution === undefined ? {} : { attribution }),
    ...(license === undefined ? {} : { license }),
    ...(level === undefined ? {} : { level }),
    ...(itemCount === undefined ? {} : { itemCount }),
  };
}

export function validateManifest(input: unknown): ContentManifest {
  const issues: ContentIssue[] = [];
  const root = recordOf(input, "Manifest", issues);
  if (root === undefined) {
    throw new ContentValidationError(issues);
  }

  if (root.version !== CONTENT_MANIFEST_VERSION) {
    issues.push({
      path: "Manifest.version",
      message: `must be ${CONTENT_MANIFEST_VERSION}.`,
    });
  }

  const rawCollections = root.collections;
  const collections: ContentManifestEntry[] = [];
  if (!Array.isArray(rawCollections)) {
    issues.push({
      path: "Manifest.collections",
      message: "must be an array.",
    });
  } else if (rawCollections.length === 0) {
    issues.push({
      path: "Manifest.collections",
      message: "must contain at least one collection.",
    });
  } else {
    rawCollections.forEach((entry, index) => {
      const parsed = parseManifestEntry(
        entry,
        `Manifest.collections[${index}]`,
        issues,
      );
      if (parsed !== undefined) {
        collections.push(parsed);
      }
    });
  }

  const seenIds = new Set<string>();
  const seenPaths = new Set<string>();
  collections.forEach((entry, index) => {
    if (entry.id.length > 0) {
      if (seenIds.has(entry.id)) {
        issues.push({
          path: `Manifest.collections[${index}].id`,
          message: `"${entry.id}" is duplicated.`,
        });
      }
      seenIds.add(entry.id);
    }
    if (entry.contentPath.length > 0) {
      if (seenPaths.has(entry.contentPath)) {
        issues.push({
          path: `Manifest.collections[${index}].contentPath`,
          message: `"${entry.contentPath}" is duplicated.`,
        });
      }
      seenPaths.add(entry.contentPath);
    }
  });

  if (issues.length > 0) {
    throw new ContentValidationError(issues);
  }

  return { version: CONTENT_MANIFEST_VERSION, collections };
}

const MEDIA_EXTENSIONS: Readonly<
  Record<Exclude<MediaReference["kind"], "other">, readonly string[]>
> = {
  audio: ["aac", "flac", "m4a", "mp3", "oga", "ogg", "opus", "wav", "weba"],
  image: ["avif", "bmp", "gif", "ico", "jpeg", "jpg", "png", "svg", "webp"],
  video: ["m4v", "mov", "mp4", "ogv", "webm"],
};
const MIME_TYPE_PATTERN = /^[^\s/]+\/[^\s/]+$/;

function isMediaKind(value: unknown): value is MediaReference["kind"] {
  return (
    value === "audio" ||
    value === "image" ||
    value === "video" ||
    value === "other"
  );
}

function mediaExtension(path: string): string | undefined {
  const fileName = path.slice(path.lastIndexOf("/") + 1);
  const dot = fileName.lastIndexOf(".");
  if (dot <= 0 || dot === fileName.length - 1) {
    return undefined;
  }
  return fileName.slice(dot + 1).toLowerCase();
}

export function hasKnownMediaExtension(
  kind: Exclude<MediaReference["kind"], "other">,
  path: string,
): boolean {
  const extension = mediaExtension(path);
  return extension !== undefined && MEDIA_EXTENSIONS[kind].includes(extension);
}

function parseMediaReference(
  value: unknown,
  path: string,
  issues: ContentIssue[],
  knownMediaPaths: ReadonlySet<string> | undefined,
): MediaReference | undefined {
  const record = recordOf(value, path, issues);
  if (record === undefined) {
    return undefined;
  }

  const mediaPath = requiredString(record, "path", path, issues);
  if (mediaPath.length > 0 && !isSafeContentPath(mediaPath)) {
    issues.push({
      path: `${path}.path`,
      message: "must be a safe relative path without traversal.",
    });
  }
  if (
    mediaPath.length > 0 &&
    knownMediaPaths !== undefined &&
    !knownMediaPaths.has(mediaPath)
  ) {
    issues.push({
      path: `${path}.path`,
      message: `references missing media "${mediaPath}".`,
    });
  }

  const kind = record.kind;
  if (!isMediaKind(kind)) {
    issues.push({
      path: `${path}.kind`,
      message: 'must be "audio", "image", "video", or "other".',
    });
  }

  const mimeType = optionalString(record, "mimeType", path, issues);
  const alt = optionalString(record, "alt", path, issues);

  if (!isMediaKind(kind)) {
    return undefined;
  }

  if (mediaPath.length > 0 && kind !== "other") {
    if (!hasKnownMediaExtension(kind, mediaPath)) {
      issues.push({
        path: `${path}.path`,
        message: `must use a known ${kind} file extension.`,
      });
    }
  }

  if (mimeType !== undefined) {
    if (!MIME_TYPE_PATTERN.test(mimeType)) {
      issues.push({
        path: `${path}.mimeType`,
        message: "must be a valid MIME type.",
      });
    } else if (
      kind !== "other" &&
      !mimeType.toLowerCase().startsWith(`${kind}/`)
    ) {
      issues.push({
        path: `${path}.mimeType`,
        message: `must be a ${kind} MIME type.`,
      });
    }
  }

  if (kind === "image" && alt === undefined) {
    issues.push({
      path: `${path}.alt`,
      message: "is required for image media.",
    });
  }

  return {
    path: mediaPath,
    kind,
    ...(mimeType === undefined ? {} : { mimeType }),
    ...(alt === undefined ? {} : { alt }),
  };
}

function parseKanjiExamples(
  value: unknown,
  path: string,
  issues: ContentIssue[],
): KanjiExample[] {
  if (!Array.isArray(value)) {
    issues.push({ path, message: "must be an array." });
    return [];
  }
  const result: KanjiExample[] = [];
  value.forEach((entry, index) => {
    const entryPath = `${path}[${index}]`;
    const record = recordOf(entry, entryPath, issues);
    if (record === undefined) {
      return;
    }
    const word = requiredString(record, "word", entryPath, issues);
    const meaning = requiredString(record, "meaning", entryPath, issues);
    const reading = optionalString(record, "reading", entryPath, issues);
    result.push({
      word,
      meaning,
      ...(reading === undefined ? {} : { reading }),
    });
  });
  return result;
}

function parseGrammarExamples(
  value: unknown,
  path: string,
  issues: ContentIssue[],
): GrammarExample[] {
  if (!Array.isArray(value)) {
    issues.push({ path, message: "must be an array." });
    return [];
  }
  const result: GrammarExample[] = [];
  value.forEach((entry, index) => {
    const entryPath = `${path}[${index}]`;
    const record = recordOf(entry, entryPath, issues);
    if (record === undefined) {
      return;
    }
    const text = optionalString(record, "text", entryPath, issues);
    if (text === undefined) {
      issues.push({
        path: entryPath,
        message: 'must include a non-empty "text" string.',
      });
    }
    const translation = requiredString(
      record,
      "translation",
      entryPath,
      issues,
    );
    const reading = optionalString(record, "reading", entryPath, issues);
    result.push({
      ...(text === undefined ? {} : { text }),
      translation,
      ...(reading === undefined ? {} : { reading }),
    });
  });
  return result;
}

/**
 * Vocabulary examples may carry a neutral `text` or the word itself. At least
 * one is required so an example never renders empty.
 */
function exampleText(
  record: Record<string, unknown>,
  path: string,
  issues: ContentIssue[],
): string | undefined {
  for (const key of ["text", "word"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim() !== "") {
      return value.trim();
    }
  }
  issues.push({
    path,
    message: "must include a non-empty text or word value.",
  });
  return undefined;
}

function parseVocabularyExamples(
  value: unknown,
  path: string,
  issues: ContentIssue[],
): VocabularyExample[] {
  if (!Array.isArray(value)) {
    issues.push({ path, message: "must be an array." });
    return [];
  }
  const result: VocabularyExample[] = [];
  value.forEach((entry, index) => {
    const entryPath = `${path}[${index}]`;
    const record = recordOf(entry, entryPath, issues);
    if (record === undefined) {
      return;
    }
    const text = exampleText(record, entryPath, issues);
    const translation = requiredString(
      record,
      "translation",
      entryPath,
      issues,
    );
    const reading = optionalString(record, "reading", entryPath, issues);
    result.push({
      ...(text === undefined ? {} : { text }),
      translation,
      ...(reading === undefined ? {} : { reading }),
    });
  });
  return result;
}

function parseSentenceBlank(
  value: unknown,
  path: string,
  issues: ContentIssue[],
): SentenceBlank | undefined {
  const record = recordOf(value, path, issues);
  if (record === undefined) {
    return undefined;
  }
  return {
    text: requiredString(record, "text", path, issues),
    answer: requiredString(record, "answer", path, issues),
  };
}

function validateReadingQuestion(
  value: unknown,
  path: string,
  issues: ContentIssue[],
): void {
  const record = recordOf(value, path, issues);
  if (record === undefined) {
    return;
  }
  requiredString(record, "prompt", path, issues);
  const choices = stringArray(record, "choices", path, issues, {
    required: true,
    nonEmpty: true,
  });
  if (choices.length === 1) {
    issues.push({
      path: `${path}.choices`,
      message: "must contain at least two choices.",
    });
  }
  const answerIndex = optionalNumber(record, "answerIndex", path, issues, {
    integer: true,
    minimum: 0,
  });
  if (
    answerIndex !== undefined &&
    choices.length > 0 &&
    answerIndex >= choices.length
  ) {
    issues.push({
      path: `${path}.answerIndex`,
      message: "must point to an existing choice.",
    });
  }
  if (answerIndex === undefined) {
    issues.push({
      path: `${path}.answerIndex`,
      message: "is required.",
    });
  }
  optionalString(record, "explanation", path, issues);
}

function validateItemData(
  type: ContentItemType,
  value: unknown,
  path: string,
  issues: ContentIssue[],
): void {
  if (type === "custom") {
    if (!isRecord(value)) {
      issues.push({ path, message: "must be a JSON object." });
      return;
    }
    if (!isJsonValue(value)) {
      issues.push({
        path,
        message: "must contain only JSON-compatible values.",
      });
    }
    return;
  }

  const record = recordOf(value, path, issues);
  if (record === undefined) {
    return;
  }

  switch (type) {
    case "kana": {
      requiredString(record, "character", path, issues);
      stringArray(record, "romaji", path, issues, {
        required: true,
        nonEmpty: true,
      });
      if (record.script !== "hiragana" && record.script !== "katakana") {
        issues.push({
          path: `${path}.script`,
          message: 'must be "hiragana" or "katakana".',
        });
      }
      if (
        record.group !== undefined &&
        (typeof record.group !== "string" ||
          !(KANA_GROUPS as readonly string[]).includes(record.group))
      ) {
        issues.push({
          path: `${path}.group`,
          message: `must be one of: ${KANA_GROUPS.join(", ")}.`,
        });
      }
      break;
    }
    case "kanji": {
      requiredString(record, "character", path, issues);
      stringArray(record, "onyomi", path, issues, { required: true });
      stringArray(record, "kunyomi", path, issues, { required: true });
      stringArray(record, "meanings", path, issues, {
        required: true,
        nonEmpty: true,
      });
      optionalNumber(record, "strokeCount", path, issues, {
        integer: true,
        minimum: 1,
      });
      stringArray(record, "radicals", path, issues);
      stringArray(record, "components", path, issues);
      if (record.examples !== undefined) {
        parseKanjiExamples(record.examples, `${path}.examples`, issues);
      }
      break;
    }
    case "vocabulary": {
      requiredString(record, "word", path, issues);
      optionalString(record, "reading", path, issues);
      stringArray(record, "readings", path, issues, { nonEmpty: true });
      stringArray(record, "meanings", path, issues, {
        required: true,
        nonEmpty: true,
      });
      stringArray(record, "partOfSpeech", path, issues);
      optionalString(record, "pitchAccent", path, issues);
      if (record.examples !== undefined) {
        parseVocabularyExamples(record.examples, `${path}.examples`, issues);
      }
      break;
    }
    case "grammar": {
      requiredString(record, "pattern", path, issues);
      requiredString(record, "meaning", path, issues);
      optionalString(record, "explanation", path, issues);
      optionalString(record, "comparison", path, issues);
      if (record.examples !== undefined) {
        parseGrammarExamples(record.examples, `${path}.examples`, issues);
      }
      if (record.cloze !== undefined) {
        const clozePath = `${path}.cloze`;
        const cloze = recordOf(record.cloze, clozePath, issues);
        if (cloze !== undefined) {
          requiredString(cloze, "text", clozePath, issues);
          requiredString(cloze, "answer", clozePath, issues);
        }
      }
      break;
    }
    case "conjugation": {
      requiredString(record, "dictionaryForm", path, issues);
      requiredString(record, "reading", path, issues);
      stringArray(record, "meanings", path, issues, {
        required: true,
        nonEmpty: true,
      });
      if (
        typeof record.wordClass !== "string" ||
        !(CONJUGATION_WORD_CLASSES as readonly string[]).includes(
          record.wordClass,
        )
      ) {
        issues.push({
          path: `${path}.wordClass`,
          message: `must be one of: ${CONJUGATION_WORD_CLASSES.join(", ")}.`,
        });
      }
      requiredString(record, "form", path, issues);
      requiredString(record, "formLabel", path, issues);
      requiredString(record, "value", path, issues);
      optionalString(record, "valueReading", path, issues);
      if (record.examples !== undefined) {
        parseVocabularyExamples(record.examples, `${path}.examples`, issues);
      }
      break;
    }
    case "counter": {
      requiredNumber(record, "value", path, issues, {
        integer: true,
        minimum: 0,
      });
      optionalString(record, "counter", path, issues);
      requiredString(record, "reading", path, issues);
      optionalString(record, "numberReading", path, issues);
      stringArray(record, "meanings", path, issues, {
        required: true,
        nonEmpty: true,
      });
      optionalString(record, "usage", path, issues);
      break;
    }
    case "sentence": {
      requiredString(record, "text", path, issues);
      optionalString(record, "reading", path, issues);
      optionalString(record, "furigana", path, issues);
      requiredString(record, "translation", path, issues);
      optionalString(record, "notes", path, issues);
      stringArray(record, "tokens", path, issues);
      if (record.blank !== undefined) {
        parseSentenceBlank(record.blank, `${path}.blank`, issues);
      }
      break;
    }
    case "reading": {
      requiredString(record, "title", path, issues);
      requiredString(record, "text", path, issues);
      optionalString(record, "reading", path, issues);
      optionalString(record, "furigana", path, issues);
      requiredString(record, "translation", path, issues);
      validateReadingQuestion(record.question, `${path}.question`, issues);
      break;
    }
  }
}

function parseItem(
  value: unknown,
  path: string,
  collectionId: string,
  languageId: string,
  collectionCategory: ContentCategory | undefined,
  issues: ContentIssue[],
  knownMediaPaths: ReadonlySet<string> | undefined,
): void {
  const record = recordOf(value, path, issues);
  if (record === undefined) {
    return;
  }

  requiredString(record, "id", path, issues);
  const itemCollectionId = requiredString(record, "collectionId", path, issues);
  const itemLanguageId = requiredString(record, "languageId", path, issues);
  const itemId = record.id;
  if (
    typeof itemId === "string" &&
    itemId.length > 0 &&
    !isSafeContentId(itemId)
  ) {
    issues.push({ path: `${path}.id`, message: "must be a safe content ID." });
  }
  const type = record.type;
  if (!isContentItemType(type)) {
    issues.push({
      path: `${path}.type`,
      message: `must be one of: ${CONTENT_ITEM_TYPES.join(", ")}.`,
    });
  } else if (collectionCategory !== undefined && type !== collectionCategory) {
    issues.push({
      path: `${path}.type`,
      message: `must be "${collectionCategory}" to match the collection category.`,
    });
  }

  stringArray(record, "tags", path, issues, { required: true });
  optionalString(record, "level", path, issues);
  optionalNumber(record, "difficulty", path, issues, { minimum: 0 });
  optionalString(record, "source", path, issues);
  const relatedItemIds = stringArray(record, "relatedItemIds", path, issues);
  relatedItemIds.forEach((relatedItemId, index) => {
    if (!isSafeContentId(relatedItemId)) {
      issues.push({
        path: `${path}.relatedItemIds[${index}]`,
        message: "must be a safe content ID.",
      });
    }
  });

  if (collectionId.length > 0 && itemCollectionId !== collectionId) {
    issues.push({
      path: `${path}.collectionId`,
      message: `"${itemCollectionId}" does not belong to collection "${collectionId}".`,
    });
  }
  if (languageId.length > 0 && itemLanguageId !== languageId) {
    issues.push({
      path: `${path}.languageId`,
      message: `"${itemLanguageId}" does not match collection language "${languageId}".`,
    });
  }

  if (record.media !== undefined) {
    if (!Array.isArray(record.media)) {
      issues.push({ path: `${path}.media`, message: "must be an array." });
    } else {
      record.media.forEach((entry, index) => {
        parseMediaReference(
          entry,
          `${path}.media[${index}]`,
          issues,
          knownMediaPaths,
        );
      });
    }
  }

  if (isContentItemType(type)) {
    validateItemData(type, record.data, `${path}.data`, issues);
  }
}

export function validateCollection(
  input: unknown,
  options: CollectionValidationOptions = {},
): ContentCollection {
  const issues: ContentIssue[] = [];
  const root = recordOf(input, "Collection", issues);
  if (root === undefined) {
    throw new ContentValidationError(issues);
  }

  const id = requiredString(root, "id", "Collection", issues);
  const languageId = requiredString(root, "languageId", "Collection", issues);
  const name = requiredString(root, "name", "Collection", issues);
  const version = requiredString(root, "version", "Collection", issues);
  if (id.length > 0 && !isSafeContentId(id)) {
    issues.push({
      path: "Collection.id",
      message: "must be a safe content ID.",
    });
  }
  const category = root.category;
  if (!isContentCategory(category)) {
    issues.push({
      path: "Collection.category",
      message: `must be one of: ${CONTENT_CATEGORIES.join(", ")}.`,
    });
  }
  if (root.source !== "builtin" && root.source !== "imported") {
    issues.push({
      path: "Collection.source",
      message: 'must be "builtin" or "imported".',
    });
  }

  const description = optionalString(root, "description", "Collection", issues);
  const attribution = optionalString(root, "attribution", "Collection", issues);
  const license = optionalString(root, "license", "Collection", issues);
  const metadata = optionalMetadata(root, "metadata", "Collection", issues);

  const rawItems = root.items;
  const itemCount = Array.isArray(rawItems) ? rawItems.length : 0;
  if (!Array.isArray(rawItems)) {
    issues.push({ path: "Collection.items", message: "must be an array." });
  } else if (rawItems.length === 0) {
    issues.push({
      path: "Collection.items",
      message: "must contain at least one learning item.",
    });
  } else {
    rawItems.forEach((item, index) => {
      parseItem(
        item,
        `Collection.items[${index}]`,
        id,
        languageId,
        isContentCategory(category) ? category : undefined,
        issues,
        options.knownMediaPaths,
      );
    });
  }

  const seenItemIds = new Set<string>();
  if (Array.isArray(rawItems)) {
    rawItems.forEach((item, index) => {
      if (!isRecord(item)) {
        return;
      }
      const itemId = item.id;
      if (typeof itemId !== "string" || itemId.length === 0) {
        return;
      }
      if (seenItemIds.has(itemId)) {
        issues.push({
          path: `Collection.items[${index}].id`,
          message: `"${itemId}" is duplicated.`,
        });
      }
      seenItemIds.add(itemId);
    });
  }

  const entry = options.manifestEntry;
  if (entry !== undefined) {
    if (entry.id !== id) {
      issues.push({
        path: "Collection.id",
        message: `must match manifest collection ID "${entry.id}".`,
      });
    }
    if (entry.name !== name) {
      issues.push({
        path: "Collection.name",
        message: `must match manifest name "${entry.name}".`,
      });
    }
    if (entry.description !== undefined && entry.description !== description) {
      issues.push({
        path: "Collection.description",
        message: "must match the manifest description.",
      });
    }
    if (entry.languageId !== languageId) {
      issues.push({
        path: "Collection.languageId",
        message: `must match manifest language "${entry.languageId}".`,
      });
    }
    if (entry.category !== category) {
      issues.push({
        path: "Collection.category",
        message: `must match manifest category "${entry.category}".`,
      });
    }
    if (entry.version !== version) {
      issues.push({
        path: "Collection.version",
        message: `must match manifest version "${entry.version}".`,
      });
    }
    if (entry.itemCount !== undefined && entry.itemCount !== itemCount) {
      issues.push({
        path: "Collection.items",
        message: `manifest declares ${entry.itemCount} item(s), found ${itemCount}.`,
      });
    }
  }

  if (issues.length > 0) {
    throw new ContentValidationError(issues);
  }

  if (!isContentCategory(category)) {
    throw new ContentValidationError([
      { path: "Collection.category", message: "is invalid." },
    ]);
  }

  return {
    id,
    languageId,
    category,
    name,
    source: root.source === "imported" ? "imported" : "builtin",
    version,
    ...(description === undefined ? {} : { description }),
    ...(attribution === undefined ? {} : { attribution }),
    ...(license === undefined ? {} : { license }),
    ...(metadata === undefined ? {} : { metadata }),
    items: Array.isArray(rawItems)
      ? (rawItems as ContentCollection["items"])
      : [],
  };
}

/**
 * Checks references after every collection has been loaded, because related
 * items may live in another collection.
 */
export function validateRelatedItemReferences(
  collection: ContentCollection,
  knownItemIds: ReadonlySet<string>,
): void {
  const issues: ContentIssue[] = [];

  collection.items.forEach((item, itemIndex) => {
    const relatedItemIds = item.relatedItemIds;
    if (relatedItemIds === undefined) {
      return;
    }

    const seen = new Set<string>();
    relatedItemIds.forEach((relatedItemId, relatedIndex) => {
      const path = `Collection.items[${itemIndex}].relatedItemIds[${relatedIndex}]`;

      if (relatedItemId === item.id) {
        issues.push({
          path,
          message: "must not reference the item itself.",
        });
        return;
      }
      if (seen.has(relatedItemId)) {
        issues.push({
          path,
          message: `"${relatedItemId}" is duplicated.`,
        });
        return;
      }
      seen.add(relatedItemId);

      if (!knownItemIds.has(relatedItemId)) {
        issues.push({
          path,
          message: `references unknown item "${relatedItemId}".`,
        });
      }
    });
  });

  if (issues.length > 0) {
    throw new ContentValidationError(issues);
  }
}
