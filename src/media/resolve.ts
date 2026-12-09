import type { MediaReference } from "../content/types";
import { decompressStoredBlob } from "../storage/compression";
import type { MediaAssetRecord, StorageAdapter } from "../storage/types";

export interface MediaResolverOptions {
  readonly storage: StorageAdapter;
  /** Base URI used for built-in assets, normally `document.baseURI`. */
  readonly baseUri: () => string;
  readonly createObjectUrl?: (blob: Blob) => string;
  readonly revokeObjectUrl?: (url: string) => void;
}

export interface MediaResolver {
  /**
   * Resolves a content media reference to a usable URL. Imported assets are
   * read from storage and exposed through an object URL; built-in assets keep
   * their relative public path, which works at HTTP roots, repository subpaths,
   * and `file://`. A stored asset is only used for the collection or pack that
   * owns it, so a missing file can never silently borrow another deck's audio.
   */
  resolve(
    reference: MediaReference,
    collectionId: string,
  ): Promise<string | undefined>;
  /**
   * Drops the stored-asset index so newly installed or removed media is seen.
   * Existing object URLs stay valid until disposed.
   */
  invalidate(): void;
  dispose(): void;
}

interface AssetIndex {
  readonly byCollectionPath: ReadonlyMap<string, MediaAssetRecord>;
  readonly byPackPath: ReadonlyMap<string, MediaAssetRecord>;
  readonly packByCollection: ReadonlyMap<string, string>;
}

function key(collectionId: string, path: string): string {
  return `${collectionId}\u0000${path}`;
}

export function createMediaResolver(
  options: MediaResolverOptions,
): MediaResolver {
  const createObjectUrl =
    options.createObjectUrl ?? ((blob: Blob) => URL.createObjectURL(blob));
  const revokeObjectUrl =
    options.revokeObjectUrl ?? ((url: string) => URL.revokeObjectURL(url));
  const objectUrls = new Map<string, string>();
  const pendingUrls = new Map<string, Promise<string | undefined>>();
  let indexPromise: Promise<AssetIndex> | undefined;
  let disposed = false;

  const loadIndex = async (): Promise<AssetIndex> => {
    const [records, collections] = await Promise.all([
      options.storage.getAll("mediaAssets"),
      options.storage.getAll("customCollections"),
    ]);
    const byCollectionPath = new Map<string, MediaAssetRecord>();
    const byPackPath = new Map<string, MediaAssetRecord>();
    const packByCollection = new Map<string, string>();
    for (const collection of collections) {
      if (collection.packId !== undefined) {
        packByCollection.set(collection.id, collection.packId);
      }
    }
    for (const record of records) {
      if (record.path === undefined) {
        continue;
      }
      if (record.collectionId !== undefined) {
        byCollectionPath.set(key(record.collectionId, record.path), record);
      }
      if (record.packId !== undefined) {
        byPackPath.set(key(record.packId, record.path), record);
      }
    }
    return { byCollectionPath, byPackPath, packByCollection };
  };

  const ensureIndex = (): Promise<AssetIndex> => {
    indexPromise ??= loadIndex();
    return indexPromise;
  };

  // Object URLs are created only for media that a view actually resolves, and
  // stored gzip blobs are only decompressed at that point.
  const urlFor = (record: MediaAssetRecord): Promise<string | undefined> => {
    const existing = objectUrls.get(record.id);
    if (existing !== undefined) {
      return Promise.resolve(existing);
    }
    const pending = pendingUrls.get(record.id);
    if (pending !== undefined) {
      return pending;
    }
    const attempt = decompressStoredBlob(
      record.blob,
      record.compression,
      record.mimeType,
    )
      .then((blob) => {
        pendingUrls.delete(record.id);
        if (disposed) {
          return undefined;
        }
        const url = createObjectUrl(blob);
        objectUrls.set(record.id, url);
        return url;
      })
      .catch((error: unknown) => {
        pendingUrls.delete(record.id);
        throw error;
      });
    pendingUrls.set(record.id, attempt);
    return attempt;
  };

  return {
    async resolve(reference, collectionId) {
      if (disposed) {
        return undefined;
      }
      const index = await ensureIndex();
      if (disposed) {
        return undefined;
      }
      const packId = index.packByCollection.get(collectionId);
      const stored =
        index.byCollectionPath.get(key(collectionId, reference.path)) ??
        (packId === undefined
          ? undefined
          : index.byPackPath.get(key(packId, reference.path)));
      if (stored !== undefined) {
        return urlFor(stored);
      }
      try {
        return new URL(reference.path, options.baseUri()).href;
      } catch {
        return undefined;
      }
    },

    invalidate() {
      indexPromise = undefined;
    },

    dispose() {
      disposed = true;
      for (const url of objectUrls.values()) {
        revokeObjectUrl(url);
      }
      objectUrls.clear();
      pendingUrls.clear();
      indexPromise = undefined;
    },
  };
}
