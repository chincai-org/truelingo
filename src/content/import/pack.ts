import {
  CONTENT_CATEGORIES,
  type ContentCategory,
  type ContentCollection,
  type MediaReference,
} from "../types";
import {
  hasKnownMediaExtension,
  isSafeContentId,
  isSafeContentPath,
} from "../validation";
import {
  ContentImportError,
  parseCollectionText,
  serializeCollectionFile,
} from "./format";
import { createZip, readZip, type ZipEntry } from "./zip";

export const PACK_FILE_NAME = "pack.json";
export const PACK_LICENSE_FILE_NAME = "LICENSE.txt";
export const PACK_FORMAT = "truelingo-content-pack";
export const PACK_FORMAT_VERSION = 1;
export const MAX_PACK_BYTES = 50 * 1024 * 1024;

export interface PackManifestCollection {
  readonly id: string;
  readonly type?: ContentCategory;
  readonly path: string;
}

export interface PackManifestAsset {
  readonly path: string;
  readonly kind: MediaReference["kind"];
  readonly mimeType?: string;
}

export interface PackManifest {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description?: string;
  readonly author?: string;
  readonly license: string;
  readonly attribution?: string;
  readonly language?: { readonly id: string; readonly name: string };
  readonly collections: readonly PackManifestCollection[];
  readonly assets: readonly PackManifestAsset[];
}

export interface PackMetadata {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description?: string;
  readonly author?: string;
  readonly license: string;
  readonly attribution?: string;
  /** Full text from the pack's optional LICENSE.txt. */
  readonly licenseText?: string;
}

export interface ImportAsset {
  readonly path: string;
  readonly kind: MediaReference["kind"];
  readonly mimeType: string;
  readonly blob: Blob;
}

export interface PreparedCollectionImport {
  readonly kind: "collection";
  readonly collection: ContentCollection;
  readonly assets: readonly ImportAsset[];
}

export interface PreparedPackImport {
  readonly kind: "pack";
  readonly pack: PackMetadata;
  readonly collections: readonly ContentCollection[];
  readonly assets: readonly ImportAsset[];
}

export type PreparedImport = PreparedCollectionImport | PreparedPackImport;

const MEDIA_KINDS: readonly MediaReference["kind"][] = [
  "audio",
  "image",
  "video",
  "other",
];

const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  aac: "audio/aac",
  avif: "image/avif",
  bmp: "image/bmp",
  flac: "audio/flac",
  gif: "image/gif",
  ico: "image/x-icon",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  m4a: "audio/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  oga: "audio/ogg",
  ogg: "audio/ogg",
  ogv: "video/ogg",
  opus: "audio/opus",
  png: "image/png",
  svg: "image/svg+xml",
  wav: "audio/wav",
  weba: "audio/webm",
  webm: "video/webm",
  webp: "image/webp",
};

const MIME_PATTERN = /^[^\s/]+\/[^\s/]+$/;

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

function optionalText(
  record: Record<string, unknown>,
  key: string,
  path: string,
): string | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    return invalid(`${path}.${key}`, "must be a non-empty string.");
  }
  return value;
}

function isMediaKind(value: unknown): value is MediaReference["kind"] {
  return (
    typeof value === "string" &&
    (MEDIA_KINDS as readonly string[]).includes(value)
  );
}

function isCategory(value: unknown): value is ContentCategory {
  return (
    typeof value === "string" &&
    (CONTENT_CATEGORIES as readonly string[]).includes(value)
  );
}

function readMediaKind(record: Record<string, unknown>, path: string) {
  const kind = record.type ?? record.kind;
  if (!isMediaKind(kind)) {
    return invalid(
      `${path}.type`,
      'must be "audio", "image", "video", or "other".',
    );
  }
  return kind;
}

function parseContentEntries(
  value: unknown,
): readonly PackManifestCollection[] {
  if (!Array.isArray(value) || value.length === 0) {
    return invalid("pack.json.content", "must contain at least one entry.");
  }
  return value.map((entry, index) => {
    const path = `pack.json.content[${index}]`;
    if (!isRecord(entry)) {
      return invalid(path, "must be an object.");
    }
    const id = requiredText(entry, "id", path);
    if (!isSafeContentId(id)) {
      invalid(`${path}.id`, "must be a safe content ID.");
    }
    const contentPath = requiredText(entry, "path", path);
    if (!isSafeContentPath(contentPath)) {
      invalid(`${path}.path`, "must be a safe relative path.");
    }
    if (!contentPath.toLowerCase().endsWith(".json")) {
      invalid(`${path}.path`, "must point to a JSON file.");
    }
    if (
      contentPath === PACK_FILE_NAME ||
      contentPath === PACK_LICENSE_FILE_NAME
    ) {
      invalid(
        `${path}.path`,
        `"${contentPath}" is reserved by the pack format.`,
      );
    }
    const type = entry.type;
    if (type !== undefined && !isCategory(type)) {
      invalid(`${path}.type`, "must be a known content category.");
    }
    return {
      id,
      path: contentPath,
      ...(type === undefined ? {} : { type }),
    };
  });
}

function parseAssetEntries(value: unknown): readonly PackManifestAsset[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    return invalid("pack.json.assets", "must be an array.");
  }
  return value.map((entry, index) => {
    const path = `pack.json.assets[${index}]`;
    if (!isRecord(entry)) {
      return invalid(path, "must be an object.");
    }
    const assetPath = requiredText(entry, "path", path);
    if (!isSafeContentPath(assetPath)) {
      invalid(`${path}.path`, "must be a safe relative path.");
    }
    if (assetPath === PACK_FILE_NAME || assetPath === PACK_LICENSE_FILE_NAME) {
      invalid(`${path}.path`, `"${assetPath}" is reserved by the pack format.`);
    }
    const kind = readMediaKind(entry, path);
    const mimeType = optionalText(entry, "mimeType", path);
    if (mimeType !== undefined && !MIME_PATTERN.test(mimeType)) {
      invalid(`${path}.mimeType`, "must be a valid MIME type.");
    }
    if (kind !== "other" && !hasKnownMediaExtension(kind, assetPath)) {
      invalid(`${path}.path`, `must use a known ${kind} file extension.`);
    }
    return {
      path: assetPath,
      kind,
      ...(mimeType === undefined ? {} : { mimeType }),
    };
  });
}

export function parsePackManifest(value: unknown): PackManifest {
  if (!isRecord(value)) {
    return invalid("pack.json", "must be a JSON object.");
  }
  if (value.format !== PACK_FORMAT) {
    return invalid("pack.json.format", `must be "${PACK_FORMAT}".`);
  }
  if (value.formatVersion !== PACK_FORMAT_VERSION) {
    return invalid(
      "pack.json.formatVersion",
      `must be ${PACK_FORMAT_VERSION}.`,
    );
  }

  const id = requiredText(value, "id", "pack.json");
  if (!isSafeContentId(id)) {
    invalid("pack.json.id", "must be a safe content ID.");
  }
  const name = requiredText(value, "name", "pack.json");
  const version = requiredText(value, "version", "pack.json");
  const license = requiredText(value, "license", "pack.json");
  const description = optionalText(value, "description", "pack.json");
  const author = optionalText(value, "author", "pack.json");
  const attribution = optionalText(value, "attribution", "pack.json");

  let language: PackManifest["language"];
  if (value.language !== undefined) {
    if (!isRecord(value.language)) {
      invalid("pack.json.language", "must be an object.");
    }
    language = {
      id: requiredText(value.language, "id", "pack.json.language"),
      name: requiredText(value.language, "name", "pack.json.language"),
    };
  }

  const collections = parseContentEntries(value.content);
  const assets = parseAssetEntries(value.assets);
  const collectionIds = new Set<string>();
  const paths = new Set<string>();

  for (const [index, collection] of collections.entries()) {
    if (collectionIds.has(collection.id)) {
      invalid(
        `pack.json.content[${index}].id`,
        `duplicates "${collection.id}".`,
      );
    }
    collectionIds.add(collection.id);
    if (paths.has(collection.path)) {
      invalid(
        `pack.json.content[${index}].path`,
        `duplicates "${collection.path}".`,
      );
    }
    paths.add(collection.path);
  }
  for (const [index, asset] of assets.entries()) {
    if (paths.has(asset.path)) {
      invalid(`pack.json.assets[${index}].path`, `duplicates "${asset.path}".`);
    }
    paths.add(asset.path);
  }

  return {
    id,
    name,
    version,
    license,
    collections,
    assets,
    ...(description === undefined ? {} : { description }),
    ...(author === undefined ? {} : { author }),
    ...(attribution === undefined ? {} : { attribution }),
    ...(language === undefined ? {} : { language }),
  };
}

function decodeText(bytes: Uint8Array, path: string): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return invalid(path, "must be valid UTF-8.");
  }
}

function parseJson(bytes: Uint8Array, path: string): unknown {
  const text = decodeText(bytes, path);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return invalid(path, "is not valid JSON.");
  }
}

function mimeForAsset(asset: PackManifestAsset): string {
  if (asset.mimeType !== undefined) {
    return asset.mimeType;
  }
  const fileName = asset.path.slice(asset.path.lastIndexOf("/") + 1);
  const dot = fileName.lastIndexOf(".");
  const extension = dot === -1 ? "" : fileName.slice(dot + 1).toLowerCase();
  return MIME_BY_EXTENSION[extension] ?? "application/octet-stream";
}

/**
 * Parses a ZIP content pack entirely in memory. Collection schemas, pack
 * identity, paths, media references, and licensing are checked before the
 * caller writes anything to storage.
 */
export async function parsePackZip(
  input: Uint8Array,
): Promise<PreparedPackImport> {
  if (input.byteLength > MAX_PACK_BYTES) {
    return invalid("Pack", `exceeds the ${MAX_PACK_BYTES}-byte archive limit.`);
  }

  const entries = await readZip(input);
  const manifestBytes = entries.get(PACK_FILE_NAME);
  if (manifestBytes === undefined) {
    return invalid("Pack", 'must contain "pack.json" at its root.');
  }
  const manifest = parsePackManifest(parseJson(manifestBytes, PACK_FILE_NAME));
  const licenseBytes = entries.get(PACK_LICENSE_FILE_NAME);
  const licenseText =
    licenseBytes === undefined
      ? undefined
      : decodeText(licenseBytes, PACK_LICENSE_FILE_NAME).trim();
  if (licenseText !== undefined && licenseText.length === 0) {
    return invalid(PACK_LICENSE_FILE_NAME, "must not be empty.");
  }

  const assets: ImportAsset[] = manifest.assets.map((asset, index) => {
    const bytes = entries.get(asset.path);
    if (bytes === undefined) {
      return invalid(
        `pack.json.assets[${index}].path`,
        `references missing file "${asset.path}".`,
      );
    }
    const mimeType = mimeForAsset(asset);
    return {
      path: asset.path,
      kind: asset.kind,
      mimeType,
      blob: new Blob([bytes as BlobPart], { type: mimeType }),
    };
  });
  const knownMediaPaths = new Set(manifest.assets.map((asset) => asset.path));

  const collections = manifest.collections.map((entry, index) => {
    const bytes = entries.get(entry.path);
    if (bytes === undefined) {
      return invalid(
        `pack.json.content[${index}].path`,
        `references missing file "${entry.path}".`,
      );
    }
    const collection = parseCollectionText(decodeText(bytes, entry.path), {
      knownMediaPaths,
    });
    if (collection.id !== entry.id) {
      invalid(
        `pack.json.content[${index}].id`,
        `declares "${entry.id}" but the file contains "${collection.id}".`,
      );
    }
    if (entry.type !== undefined && collection.category !== entry.type) {
      invalid(
        `pack.json.content[${index}].type`,
        `declares "${entry.type}" but the file uses "${collection.category}".`,
      );
    }
    if (
      manifest.language !== undefined &&
      collection.languageId !== manifest.language.id
    ) {
      invalid(
        `pack.json.content[${index}].path`,
        `uses language "${collection.languageId}" instead of "${manifest.language.id}".`,
      );
    }
    return collection;
  });

  const collectionIds = new Set<string>();
  const itemIds = new Set<string>();
  for (const collection of collections) {
    if (collectionIds.has(collection.id)) {
      invalid("pack.json.content", `duplicates "${collection.id}".`);
    }
    collectionIds.add(collection.id);
    for (const item of collection.items) {
      if (itemIds.has(item.id)) {
        invalid(
          "pack.json.content",
          `duplicate item ID "${item.id}" across collections.`,
        );
      }
      itemIds.add(item.id);
    }
  }

  return {
    kind: "pack",
    pack: {
      id: manifest.id,
      name: manifest.name,
      version: manifest.version,
      license: manifest.license,
      ...(manifest.description === undefined
        ? {}
        : { description: manifest.description }),
      ...(manifest.author === undefined ? {} : { author: manifest.author }),
      ...(manifest.attribution === undefined
        ? {}
        : { attribution: manifest.attribution }),
      ...(licenseText === undefined ? {} : { licenseText }),
    },
    collections,
    assets,
  };
}

export interface PackExportInput {
  readonly pack: PackMetadata;
  readonly collections: readonly ContentCollection[];
  readonly assets: readonly ImportAsset[];
}

/**
 * Builds a stored (uncompressed) ZIP pack. Collection files use the versioned
 * native envelope, and assets keep their pack-relative paths.
 */
export async function buildPackZip(
  input: PackExportInput,
  options: { readonly now?: Date } = {},
): Promise<Uint8Array> {
  if (input.collections.length === 0) {
    throw new ContentImportError([
      { path: "Pack", message: "must contain at least one collection." },
    ]);
  }

  const encoder = new TextEncoder();
  const content = input.collections.map((collection, index) => {
    const path = `content/collection-${String(index + 1).padStart(3, "0")}.json`;
    return {
      id: collection.id,
      type: collection.category,
      path,
      bytes: encoder.encode(serializeCollectionFile(collection)),
    };
  });

  const manifest: {
    format: string;
    formatVersion: number;
    id: string;
    name: string;
    version: string;
    license: string;
    description?: string;
    author?: string;
    attribution?: string;
    content: { id: string; type: string; path: string }[];
    assets: { path: string; type: string; mimeType: string }[];
  } = {
    format: PACK_FORMAT,
    formatVersion: PACK_FORMAT_VERSION,
    id: input.pack.id,
    name: input.pack.name,
    version: input.pack.version,
    license: input.pack.license,
    content: content.map(({ id, type, path }) => ({ id, type, path })),
    assets: input.assets.map((asset) => ({
      path: asset.path,
      type: asset.kind,
      mimeType: asset.mimeType,
    })),
    ...(input.pack.description === undefined
      ? {}
      : { description: input.pack.description }),
    ...(input.pack.author === undefined ? {} : { author: input.pack.author }),
    ...(input.pack.attribution === undefined
      ? {}
      : { attribution: input.pack.attribution }),
  };

  const zipEntries: ZipEntry[] = [
    {
      path: PACK_FILE_NAME,
      bytes: encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`),
    },
    ...content.map(({ path, bytes }) => ({ path, bytes })),
  ];

  const licenseLines = [
    `License: ${input.pack.license}`,
    ...(input.pack.attribution === undefined
      ? []
      : [`Attribution: ${input.pack.attribution}`]),
  ];
  zipEntries.push({
    path: PACK_LICENSE_FILE_NAME,
    bytes: encoder.encode(
      input.pack.licenseText ?? `${licenseLines.join("\n")}\n`,
    ),
  });

  for (const asset of input.assets) {
    if (
      asset.path === PACK_FILE_NAME ||
      asset.path === PACK_LICENSE_FILE_NAME ||
      content.some((entry) => entry.path === asset.path)
    ) {
      throw new ContentImportError([
        {
          path: "Pack.assets",
          message: `asset path "${asset.path}" collides with a generated file.`,
        },
      ]);
    }
    const bytes = new Uint8Array(await asset.blob.arrayBuffer());
    zipEntries.push({ path: asset.path, bytes });
  }

  return createZip(zipEntries, options);
}
