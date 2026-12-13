import { isJsonValue, type JsonValue } from "../../core/json";
import {
  compressBlobForStorage,
  decompressStoredBlob,
} from "../../storage/compression";
import { pendingSyncMetadata } from "../../storage/sync";
import type {
  CustomCollectionRecord,
  CustomItemRecord,
  InstalledPackRecord,
  MediaAssetRecord,
  StorageAdapter,
} from "../../storage/types";
import type { ContentLoadFailure } from "../loader";
import type { ContentCollection, ContentItem, MediaReference } from "../types";
import { ContentValidationError, validateCollection } from "../validation";
import type { ImportAsset } from "./pack";

export interface StoredContentSnapshot {
  readonly packs: readonly InstalledPackRecord[];
  readonly collections: readonly CustomCollectionRecord[];
  readonly items: readonly CustomItemRecord[];
  readonly media: readonly MediaAssetRecord[];
}

export interface RestoredCollection {
  readonly record: CustomCollectionRecord;
  readonly collection: ContentCollection;
}

export interface RestoredContent {
  readonly collections: readonly RestoredCollection[];
  readonly failures: readonly ContentLoadFailure[];
}

export async function readStoredContent(
  storage: StorageAdapter,
): Promise<StoredContentSnapshot> {
  const [packs, collections, items, media] = await Promise.all([
    storage.getAll("installedPacks"),
    storage.getAll("customCollections"),
    storage.getAll("customItems"),
    storage.getAll("mediaAssets"),
  ]);
  return { packs, collections, items, media };
}

function failure(id: string, error: unknown): ContentLoadFailure {
  if (error instanceof ContentValidationError) {
    return { collectionId: id, message: error.message, issues: error.issues };
  }
  return {
    collectionId: id,
    message: error instanceof Error ? error.message : String(error),
  };
}

function recordOf(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ContentValidationError([
      { path, message: "must be a JSON object." },
    ]);
  }
  return value as Record<string, unknown>;
}

function itemFromRecord(item: CustomItemRecord): ContentItem {
  if (!isJsonValue(item.data)) {
    throw new ContentValidationError([
      {
        path: `Item "${item.id}".data`,
        message: "must contain JSON-compatible values.",
      },
    ]);
  }
  return {
    id: item.id,
    languageId: item.languageId,
    type: item.type as ContentItem["type"],
    collectionId: item.collectionId,
    tags: item.tags ?? [],
    ...(item.level === undefined ? {} : { level: item.level }),
    ...(item.difficulty === undefined ? {} : { difficulty: item.difficulty }),
    ...(item.source === undefined ? {} : { source: item.source }),
    ...(item.relatedItemIds === undefined
      ? {}
      : { relatedItemIds: item.relatedItemIds }),
    ...(item.media === undefined ? {} : { media: item.media }),
    data: upgradeStoredData(item.data),
  } as ContentItem;
}

/**
 * Releases before 0.2 stored example text under the Japanese-specific
 * `japanese` key. Rename it while restoring so installed collections keep
 * working without accepting that key in new imports.
 */
function upgradeStoredData(value: JsonValue): JsonValue {
  if (Array.isArray(value)) {
    return value.map(upgradeStoredData);
  }
  if (typeof value !== "object" || value === null) {
    return value;
  }

  const upgraded: Record<string, JsonValue> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (key === "japanese") {
      if (!("text" in value)) {
        upgraded.text = upgradeStoredData(entry);
      }
      continue;
    }
    upgraded[key] = upgradeStoredData(entry);
  }
  return upgraded;
}

/**
 * Rebuilds a collection from the generic storage records. Validation runs on
 * every load, so a corrupted or partially restored record is reported instead
 * of entering the registry.
 */
export function restoreCollection(
  record: CustomCollectionRecord,
  items: readonly CustomItemRecord[],
): ContentCollection {
  const collectionItems = items.filter(
    (item) => item.collectionId === record.id,
  );
  const category = record.category ?? collectionItems[0]?.type;
  if (category === undefined) {
    throw new ContentValidationError([
      { path: "Collection.category", message: "is missing." },
    ]);
  }

  let metadata: Readonly<Record<string, unknown>> | undefined;
  if (record.metadata !== undefined) {
    const value = recordOf(record.metadata, "Collection.metadata");
    if (!isJsonValue(value)) {
      throw new ContentValidationError([
        {
          path: "Collection.metadata",
          message: "must contain JSON-compatible values.",
        },
      ]);
    }
    metadata = value;
  }

  return validateCollection({
    id: record.id,
    languageId: record.languageId,
    category,
    name: record.name,
    source: "imported",
    version: record.version ?? "1.0.0",
    ...(record.description === undefined
      ? {}
      : { description: record.description }),
    ...(record.attribution === undefined
      ? {}
      : { attribution: record.attribution }),
    ...(record.license === undefined ? {} : { license: record.license }),
    ...(metadata === undefined ? {} : { metadata }),
    items: collectionItems.map(itemFromRecord),
  });
}

export function restoreStoredCollections(
  snapshot: StoredContentSnapshot,
): RestoredContent {
  const restored: RestoredCollection[] = [];
  const failures: ContentLoadFailure[] = [];

  for (const record of snapshot.collections) {
    try {
      restored.push({
        record,
        collection: restoreCollection(record, snapshot.items),
      });
    } catch (error) {
      failures.push(failure(record.id, error));
    }
  }

  return { collections: restored, failures };
}

export function collectionRecords(
  collection: ContentCollection,
  options: {
    readonly now: string;
    readonly packId?: string;
    readonly enabled?: boolean;
    readonly createdAt?: string;
  },
): {
  readonly collection: CustomCollectionRecord;
  readonly items: CustomItemRecord[];
} {
  const metadata = collection.metadata;
  if (metadata !== undefined && !isJsonValue(metadata)) {
    throw new ContentValidationError([
      {
        path: "Collection.metadata",
        message: "must contain JSON-compatible values.",
      },
    ]);
  }

  const record: CustomCollectionRecord = {
    id: collection.id,
    name: collection.name,
    languageId: collection.languageId,
    category: collection.category,
    version: collection.version,
    source: "imported",
    ...(collection.description === undefined
      ? {}
      : { description: collection.description }),
    ...(collection.attribution === undefined
      ? {}
      : { attribution: collection.attribution }),
    ...(collection.license === undefined
      ? {}
      : { license: collection.license }),
    ...(metadata === undefined ? {} : { metadata }),
    ...(options.packId === undefined ? {} : { packId: options.packId }),
    enabled: options.enabled ?? true,
    sync: pendingSyncMetadata(),
    createdAt: options.createdAt ?? options.now,
    updatedAt: options.now,
  };

  const items = collection.items.map((item): CustomItemRecord => {
    if (!isJsonValue(item.data)) {
      throw new ContentValidationError([
        {
          path: `Collection.items.${item.id}.data`,
          message: "must contain JSON-compatible values.",
        },
      ]);
    }
    return {
      id: item.id,
      collectionId: item.collectionId,
      languageId: item.languageId,
      type: item.type,
      data: item.data,
      tags: [...item.tags],
      ...(item.level === undefined ? {} : { level: item.level }),
      ...(item.difficulty === undefined ? {} : { difficulty: item.difficulty }),
      ...(item.source === undefined ? {} : { source: item.source }),
      ...(item.relatedItemIds === undefined
        ? {}
        : { relatedItemIds: [...item.relatedItemIds] }),
      ...(item.media === undefined
        ? {}
        : { media: item.media.map((media) => ({ ...media })) }),
      sync: pendingSyncMetadata(),
      createdAt: options.now,
      updatedAt: options.now,
    } satisfies CustomItemRecord;
  });

  return { collection: record, items };
}

export async function mediaRecordFor(
  asset: ImportAsset,
  owner: { readonly packId?: string; readonly collectionId?: string },
  now: string,
): Promise<MediaAssetRecord> {
  const ownerId = owner.packId ?? owner.collectionId;
  if (ownerId === undefined) {
    throw new Error("A media asset must have an owner.");
  }
  const prepared = await compressBlobForStorage(asset.blob);
  return {
    id: `${ownerId}:${asset.path}`,
    ...(owner.packId === undefined ? {} : { packId: owner.packId }),
    ...(owner.collectionId === undefined
      ? {}
      : { collectionId: owner.collectionId }),
    path: asset.path,
    kind: asset.kind,
    mimeType: asset.mimeType,
    ...(prepared.compression === undefined
      ? {}
      : { compression: prepared.compression }),
    blob: prepared.blob,
    createdAt: now,
    updatedAt: now,
  };
}

export async function mediaAssetsFor(
  media: readonly MediaAssetRecord[],
): Promise<ImportAsset[]> {
  return Promise.all(
    media.map(async (record) => {
      if (record.path === undefined) {
        throw new Error(`Media asset "${record.id}" has no stored path.`);
      }
      return {
        path: record.path,
        kind: record.kind ?? kindFromMime(record.mimeType),
        mimeType: record.mimeType,
        blob: await decompressStoredBlob(
          record.blob,
          record.compression,
          record.mimeType,
        ),
      };
    }),
  );
}

function kindFromMime(mimeType: string): MediaReference["kind"] {
  if (mimeType.startsWith("audio/")) {
    return "audio";
  }
  if (mimeType.startsWith("image/")) {
    return "image";
  }
  if (mimeType.startsWith("video/")) {
    return "video";
  }
  return "other";
}
