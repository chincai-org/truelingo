import { createUniqueId } from "../../core/id";
import { pendingSyncMetadata } from "../../storage/sync";
import type {
  CustomCollectionRecord,
  InstalledPackRecord,
  StorageAdapter,
} from "../../storage/types";
import type { ContentLoadFailure } from "../loader";
import type { ContentRegistry } from "../registry";
import type { ContentCollection } from "../types";
import { serializeCollectionFile } from "./format";
import { buildPackZip, PACK_FORMAT_VERSION, type PreparedImport } from "./pack";
import {
  collectionRecords,
  mediaAssetsFor,
  mediaRecordFor,
  readStoredContent,
  restoreCollection,
  restoreStoredCollections,
  type StoredContentSnapshot,
} from "./store";

export type ImportConflictMode = "skip" | "replace" | "copy";

export interface ImportPreviewCollection {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly languageId: string;
  readonly version: string;
  readonly itemCount: number;
  readonly conflict: "none" | "imported" | "builtin";
  readonly packId?: string;
}

export interface ImportPreview {
  readonly kind: PreparedImport["kind"];
  readonly name: string;
  readonly version: string;
  readonly description?: string;
  readonly author?: string;
  readonly license?: string;
  readonly attribution?: string;
  readonly collections: readonly ImportPreviewCollection[];
  readonly assetCount: number;
  readonly packConflict: boolean;
}

export interface InstallResult {
  readonly packId?: string;
  readonly installedCollectionIds: readonly string[];
  readonly skippedCollectionIds: readonly string[];
  readonly replacedCollectionIds: readonly string[];
  readonly copiedCollections: readonly {
    readonly from: string;
    readonly to: string;
  }[];
}

export interface RemoveResult {
  readonly removedCollectionIds: readonly string[];
  readonly affectedStudySetIds: readonly string[];
}

export interface ImportedCollectionSummary {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly languageId: string;
  readonly itemCount: number;
  readonly enabled: boolean;
  readonly packId?: string;
  readonly license?: string;
}

export interface EnableResult {
  readonly enabled: boolean;
  readonly affectedStudySetIds: readonly string[];
}

export interface ContentManager {
  preview(prepared: PreparedImport): Promise<ImportPreview>;
  install(
    prepared: PreparedImport,
    mode: ImportConflictMode,
  ): Promise<InstallResult>;
  listPacks(): Promise<readonly InstalledPackRecord[]>;
  listCollections(): Promise<readonly ImportedCollectionSummary[]>;
  setCollectionEnabled(
    collectionId: string,
    enabled: boolean,
  ): Promise<EnableResult>;
  removePack(packId: string): Promise<RemoveResult>;
  removeCollection(collectionId: string): Promise<RemoveResult>;
  exportCollectionJson(
    collectionId: string,
  ): Promise<{ readonly fileName: string; readonly text: string }>;
  exportPackZip(
    packId: string,
  ): Promise<{ readonly fileName: string; readonly bytes: Uint8Array }>;
}

export interface ContentManagerOptions {
  readonly now?: () => Date;
  readonly createId?: (prefix: string) => string;
}

class ContentLibraryError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "ContentLibraryError";
  }
}

function requireRecord<T>(value: T | undefined, message: string): T {
  if (value === undefined) {
    throw new ContentLibraryError(message);
  }
  return value;
}

function preparedCollections(
  prepared: PreparedImport,
): readonly ContentCollection[] {
  return prepared.kind === "pack"
    ? prepared.collections
    : [prepared.collection];
}

function fileSafe(value: string): string {
  return value.replace(/[^A-Za-z0-9._-]+/gu, "-").replace(/^-+|-+$/gu, "");
}

interface CopyPlan {
  readonly collectionIds: ReadonlyMap<string, string>;
  readonly itemIds: ReadonlyMap<string, string>;
}

/**
 * Copies keep related-item references inside the copied set. References to
 * content that is not copied stay pointed at the installed originals.
 */
function copyPlan(
  collections: readonly ContentCollection[],
  createId: (prefix: string) => string,
): CopyPlan {
  const collectionIds = new Map<string, string>();
  const itemIds = new Map<string, string>();
  for (const collection of collections) {
    const id = `${collection.id}:${createId("copy")}`;
    collectionIds.set(collection.id, id);
    for (const [index, item] of collection.items.entries()) {
      itemIds.set(item.id, `${id}:item:${String(index + 1).padStart(4, "0")}`);
    }
  }
  return { collectionIds, itemIds };
}

function copiedCollection(
  collection: ContentCollection,
  plan: CopyPlan,
): ContentCollection {
  const id = requireRecord(
    plan.collectionIds.get(collection.id),
    "Copied collection ID is missing.",
  );

  return {
    ...collection,
    id,
    source: "imported",
    items: collection.items.map((item) => ({
      ...item,
      id: requireRecord(
        plan.itemIds.get(item.id),
        "Copied item ID is missing.",
      ),
      collectionId: id,
      ...(item.relatedItemIds === undefined
        ? {}
        : {
            relatedItemIds: item.relatedItemIds.map(
              (relatedId) => plan.itemIds.get(relatedId) ?? relatedId,
            ),
          }),
    })),
  };
}

function collectionSummary(
  record: CustomCollectionRecord,
  snapshot: StoredContentSnapshot,
): ImportedCollectionSummary {
  const itemCount = snapshot.items.filter(
    (item) => item.collectionId === record.id,
  ).length;
  return {
    id: record.id,
    name: record.name,
    category: record.category ?? "unknown",
    languageId: record.languageId,
    itemCount,
    enabled: record.enabled !== false,
    ...(record.packId === undefined ? {} : { packId: record.packId }),
    ...(record.license === undefined ? {} : { license: record.license }),
  };
}

function previewConflicts(
  prepared: PreparedImport,
  registry: ContentRegistry,
  snapshot: StoredContentSnapshot,
): ImportPreview {
  const stored = new Map(
    snapshot.collections.map((record) => [record.id, record]),
  );
  const collections = preparedCollections(prepared).map((collection) => {
    const record = stored.get(collection.id);
    const conflict =
      record !== undefined
        ? "imported"
        : registry.get(collection.id) !== undefined
          ? "builtin"
          : "none";
    return {
      id: collection.id,
      name: collection.name,
      category: collection.category,
      languageId: collection.languageId,
      version: collection.version,
      itemCount: collection.items.length,
      conflict,
      ...(record?.packId === undefined ? {} : { packId: record.packId }),
    } as const;
  });
  const packConflict =
    prepared.kind === "pack" &&
    snapshot.packs.some((record) => record.id === prepared.pack.id);

  return {
    kind: prepared.kind,
    name:
      prepared.kind === "pack" ? prepared.pack.name : prepared.collection.name,
    version:
      prepared.kind === "pack"
        ? prepared.pack.version
        : prepared.collection.version,
    ...(prepared.kind === "pack"
      ? {
          ...(prepared.pack.description === undefined
            ? {}
            : { description: prepared.pack.description }),
          ...(prepared.pack.author === undefined
            ? {}
            : { author: prepared.pack.author }),
          license: prepared.pack.license,
          ...(prepared.pack.attribution === undefined
            ? {}
            : { attribution: prepared.pack.attribution }),
        }
      : {
          ...(prepared.collection.description === undefined
            ? {}
            : { description: prepared.collection.description }),
          ...(prepared.collection.license === undefined
            ? {}
            : { license: prepared.collection.license }),
          ...(prepared.collection.attribution === undefined
            ? {}
            : { attribution: prepared.collection.attribution }),
        }),
    collections,
    assetCount: prepared.assets.length,
    packConflict,
  };
}

function affectedStudySets(
  studySets: readonly {
    readonly id: string;
    readonly collectionIds: readonly string[];
  }[],
  removed: ReadonlySet<string>,
): string[] {
  return studySets
    .filter((studySet) =>
      studySet.collectionIds.some((collectionId) => removed.has(collectionId)),
    )
    .map((studySet) => studySet.id);
}

export function createContentManager(
  storage: StorageAdapter,
  registry: ContentRegistry,
  options: ContentManagerOptions = {},
): ContentManager {
  const now = options.now ?? (() => new Date());
  const createId = options.createId ?? createUniqueId;

  async function snapshot(): Promise<StoredContentSnapshot> {
    return readStoredContent(storage);
  }

  return {
    async preview(prepared) {
      return previewConflicts(prepared, registry, await snapshot());
    },

    async listPacks() {
      const stored = await snapshot();
      return [...stored.packs].sort((left, right) =>
        left.installedAt.localeCompare(right.installedAt),
      );
    },

    async listCollections() {
      const stored = await snapshot();
      return stored.collections
        .map((record) => collectionSummary(record, stored))
        .sort((left, right) => left.name.localeCompare(right.name));
    },

    async install(prepared, mode) {
      const stored = await snapshot();
      const nowIso = now().toISOString();
      const packs = new Map(stored.packs.map((record) => [record.id, record]));
      const collections = new Map(
        stored.collections.map((record) => [record.id, record]),
      );
      const items = new Map(stored.items.map((record) => [record.id, record]));
      const media = new Map(stored.media.map((record) => [record.id, record]));
      const removedCollectionIds = new Set<string>();
      const replacedCollectionIds = new Set<string>();
      const skippedCollectionIds: string[] = [];
      const copiedCollections: { from: string; to: string }[] = [];

      let finalPackId: string | undefined;
      let finalPackRecord: InstalledPackRecord | undefined;

      if (prepared.kind === "pack") {
        const existingPack = packs.get(prepared.pack.id);
        finalPackId = prepared.pack.id;

        if (existingPack !== undefined) {
          if (mode === "skip") {
            return {
              packId: prepared.pack.id,
              installedCollectionIds: [],
              skippedCollectionIds: preparedCollections(prepared).map(
                (collection) => collection.id,
              ),
              replacedCollectionIds: [],
              copiedCollections: [],
            };
          }
          if (mode === "copy") {
            finalPackId = `${prepared.pack.id}:${createId("copy")}`;
          } else {
            for (const record of stored.collections) {
              if (record.packId === prepared.pack.id) {
                removedCollectionIds.add(record.id);
              }
            }
            for (const record of stored.media) {
              if (record.packId === prepared.pack.id) {
                media.delete(record.id);
              }
            }
          }
        }
      }

      const copySources =
        mode === "copy"
          ? preparedCollections(prepared).filter((source) => {
              const existing = collections.get(source.id);
              return (
                !removedCollectionIds.has(source.id) &&
                (existing !== undefined ||
                  registry.get(source.id) !== undefined)
              );
            })
          : [];
      const copies = copyPlan(copySources, createId);
      const planned: {
        readonly collection: ContentCollection;
        readonly action: "new" | "replace" | "copy";
      }[] = [];

      for (const source of preparedCollections(prepared)) {
        const existing = collections.get(source.id);
        const builtin =
          existing === undefined && registry.get(source.id) !== undefined;
        const alreadyRemoved = removedCollectionIds.has(source.id);

        if (!alreadyRemoved && (existing !== undefined || builtin)) {
          if (mode === "skip") {
            skippedCollectionIds.push(source.id);
            continue;
          }
          if (mode === "copy") {
            const copy = copiedCollection(source, copies);
            copiedCollections.push({ from: source.id, to: copy.id });
            planned.push({ collection: copy, action: "copy" });
            continue;
          }
          if (builtin) {
            throw new ContentLibraryError(
              `Collection "${source.id}" is built in and cannot be replaced.`,
            );
          }
          if (existing === undefined) {
            throw new ContentLibraryError(
              `Collection "${source.id}" could not be resolved.`,
            );
          }
          if (
            prepared.kind === "pack" &&
            existing.packId !== prepared.pack.id
          ) {
            throw new ContentLibraryError(
              `Collection "${source.id}" belongs to another content pack. Choose copy or skip.`,
            );
          }
          if (prepared.kind === "collection" && existing.packId !== undefined) {
            throw new ContentLibraryError(
              `Collection "${source.id}" belongs to a content pack. Choose copy or skip.`,
            );
          }
          removedCollectionIds.add(existing.id);
          replacedCollectionIds.add(existing.id);
          if (existing.packId === undefined) {
            for (const record of stored.media) {
              if (record.collectionId === existing.id) {
                media.delete(record.id);
              }
            }
          }
          planned.push({ collection: source, action: "replace" });
          continue;
        }

        planned.push({ collection: source, action: "new" });
      }

      if (planned.length === 0) {
        return {
          ...(finalPackId === undefined ? {} : { packId: finalPackId }),
          installedCollectionIds: [],
          skippedCollectionIds,
          replacedCollectionIds: [],
          copiedCollections,
        };
      }

      for (const collectionId of removedCollectionIds) {
        collections.delete(collectionId);
      }
      for (const record of stored.items) {
        if (removedCollectionIds.has(record.collectionId)) {
          items.delete(record.id);
        }
      }

      for (const plan of planned) {
        const records = collectionRecords(plan.collection, {
          now: nowIso,
          ...(finalPackId === undefined ? {} : { packId: finalPackId }),
        });
        collections.set(records.collection.id, records.collection);
        for (const item of records.items) {
          items.set(item.id, item);
        }
      }

      if (prepared.kind === "pack" && finalPackId !== undefined) {
        const existingPack = packs.get(prepared.pack.id);
        finalPackRecord = {
          id: finalPackId,
          name: prepared.pack.name,
          version: prepared.pack.version,
          installedAt:
            existingPack !== undefined && finalPackId === prepared.pack.id
              ? existingPack.installedAt
              : nowIso,
          updatedAt: nowIso,
          formatVersion: PACK_FORMAT_VERSION,
          license: prepared.pack.license,
          ...(prepared.pack.licenseText === undefined
            ? {}
            : { licenseText: prepared.pack.licenseText }),
          ...(prepared.pack.description === undefined
            ? {}
            : { description: prepared.pack.description }),
          ...(prepared.pack.author === undefined
            ? {}
            : { author: prepared.pack.author }),
          ...(prepared.pack.attribution === undefined
            ? {}
            : { attribution: prepared.pack.attribution }),
          languageIds: [
            ...new Set(planned.map((plan) => plan.collection.languageId)),
          ],
          collectionIds: planned.map((plan) => plan.collection.id),
          sync: pendingSyncMetadata(existingPack?.sync),
        };
        packs.set(finalPackRecord.id, finalPackRecord);
      }

      if (prepared.kind === "pack" && finalPackId !== undefined) {
        for (const asset of prepared.assets) {
          const record = await mediaRecordFor(
            asset,
            { packId: finalPackId },
            nowIso,
          );
          media.set(record.id, record);
        }
      }

      const plannedCollectionIds = new Set(
        planned.map((plan) => plan.collection.id),
      );
      const knownItemIds = new Set<string>();
      for (const collection of registry.list()) {
        if (
          removedCollectionIds.has(collection.id) ||
          plannedCollectionIds.has(collection.id)
        ) {
          continue;
        }
        for (const item of collection.items) {
          knownItemIds.add(item.id);
        }
      }
      for (const item of items.values()) {
        if (!plannedCollectionIds.has(item.collectionId)) {
          knownItemIds.add(item.id);
        }
      }
      for (const plan of planned) {
        for (const item of plan.collection.items) {
          if (knownItemIds.has(item.id)) {
            throw new ContentLibraryError(
              `Item "${item.id}" is already registered.`,
            );
          }
          knownItemIds.add(item.id);
        }
      }

      await storage.writeAll(
        {
          installedPacks: [...packs.values()],
          customCollections: [...collections.values()],
          customItems: [...items.values()],
          mediaAssets: [...media.values()],
        },
        { replace: true },
      );

      for (const collectionId of removedCollectionIds) {
        registry.remove(collectionId);
      }
      for (const plan of planned) {
        registry.register(plan.collection);
      }

      return {
        ...(finalPackId === undefined ? {} : { packId: finalPackId }),
        installedCollectionIds: planned.map((plan) => plan.collection.id),
        skippedCollectionIds,
        replacedCollectionIds: [...replacedCollectionIds],
        copiedCollections,
      };
    },

    async setCollectionEnabled(collectionId, enabled) {
      const stored = await snapshot();
      const record = requireRecord(
        stored.collections.find((candidate) => candidate.id === collectionId),
        `Collection "${collectionId}" is not installed.`,
      );
      const update: CustomCollectionRecord = {
        ...record,
        enabled,
        sync: pendingSyncMetadata(record.sync),
        updatedAt: now().toISOString(),
      };

      if (enabled) {
        const restored = restoreCollection(record, stored.items);
        if (registry.get(collectionId) !== undefined) {
          throw new ContentLibraryError(
            `Collection "${collectionId}" is already registered.`,
          );
        }
        registry.register(restored);
        try {
          await storage.put("customCollections", update);
        } catch (error) {
          registry.remove(collectionId);
          throw error;
        }
      } else {
        await storage.put("customCollections", update);
        registry.remove(collectionId);
      }

      return {
        enabled,
        affectedStudySetIds: affectedStudySets(
          await storage.getAll("studySets"),
          new Set([collectionId]),
        ),
      };
    },

    async removePack(packId) {
      const stored = await snapshot();
      const target = stored.collections.filter(
        (record) => record.packId === packId,
      );
      if (!stored.packs.some((record) => record.id === packId)) {
        throw new ContentLibraryError(`Pack "${packId}" is not installed.`);
      }
      const removed = new Set(target.map((record) => record.id));
      const affected = affectedStudySets(
        await storage.getAll("studySets"),
        removed,
      );

      await storage.writeAll(
        {
          installedPacks: stored.packs.filter((record) => record.id !== packId),
          customCollections: stored.collections.filter(
            (record) => record.packId !== packId,
          ),
          customItems: stored.items.filter(
            (record) => !removed.has(record.collectionId),
          ),
          mediaAssets: stored.media.filter(
            (record) => record.packId !== packId,
          ),
        },
        { replace: true },
      );

      for (const collectionId of removed) {
        registry.remove(collectionId);
      }
      return {
        removedCollectionIds: [...removed],
        affectedStudySetIds: affected,
      };
    },

    async removeCollection(collectionId) {
      const stored = await snapshot();
      const record = requireRecord(
        stored.collections.find((candidate) => candidate.id === collectionId),
        `Collection "${collectionId}" is not installed.`,
      );
      if (record.packId !== undefined) {
        throw new ContentLibraryError(
          "This collection belongs to a content pack. Remove the pack instead.",
        );
      }
      const affected = affectedStudySets(
        await storage.getAll("studySets"),
        new Set([collectionId]),
      );

      await storage.writeAll(
        {
          customCollections: stored.collections.filter(
            (candidate) => candidate.id !== collectionId,
          ),
          customItems: stored.items.filter(
            (candidate) => candidate.collectionId !== collectionId,
          ),
          mediaAssets: stored.media.filter(
            (candidate) => candidate.collectionId !== collectionId,
          ),
        },
        { replace: true },
      );

      registry.remove(collectionId);
      return {
        removedCollectionIds: [collectionId],
        affectedStudySetIds: affected,
      };
    },

    async exportCollectionJson(collectionId) {
      const stored = await snapshot();
      const record = requireRecord(
        stored.collections.find((candidate) => candidate.id === collectionId),
        `Collection "${collectionId}" is not installed.`,
      );
      const collection = restoreCollection(record, stored.items);
      return {
        fileName: `${fileSafe(collection.id) || "truelingo-collection"}.json`,
        text: serializeCollectionFile(collection),
      };
    },

    async exportPackZip(packId) {
      const stored = await snapshot();
      const pack = requireRecord(
        stored.packs.find((candidate) => candidate.id === packId),
        `Pack "${packId}" is not installed.`,
      );
      const records = stored.collections.filter(
        (record) => record.packId === packId,
      );
      if (records.length === 0) {
        throw new ContentLibraryError(
          `Pack "${packId}" has no installed collections.`,
        );
      }
      const collections = records.map((record) =>
        restoreCollection(record, stored.items),
      );
      const media = stored.media.filter((record) => record.packId === packId);
      const firstLicense = collections.find(
        (collection) => collection.license !== undefined,
      )?.license;
      const firstAttribution = collections.find(
        (collection) => collection.attribution !== undefined,
      )?.attribution;

      const bytes = await buildPackZip({
        pack: {
          id: pack.id,
          name: pack.name,
          version: pack.version,
          license: pack.license ?? firstLicense ?? "NOASSERTION",
          ...(pack.licenseText === undefined
            ? {}
            : { licenseText: pack.licenseText }),
          ...(pack.description === undefined
            ? {}
            : { description: pack.description }),
          ...(pack.author === undefined ? {} : { author: pack.author }),
          ...((pack.attribution ?? firstAttribution) === undefined
            ? {}
            : { attribution: pack.attribution ?? firstAttribution }),
        },
        collections,
        assets: await mediaAssetsFor(media),
      });

      return {
        fileName: `${fileSafe(pack.id) || "truelingo-pack"}.zip`,
        bytes,
      };
    },
  };
}

export async function loadStoredContent(
  storage: StorageAdapter,
  registry: ContentRegistry,
): Promise<readonly ContentLoadFailure[]> {
  const restored = restoreStoredCollections(await readStoredContent(storage));
  const failures: ContentLoadFailure[] = [...restored.failures];
  for (const candidate of restored.collections) {
    if (candidate.record.enabled === false) {
      continue;
    }
    try {
      registry.register(candidate.collection);
    } catch (error) {
      failures.push({
        collectionId: candidate.collection.id,
        message:
          error instanceof Error
            ? error.message
            : `Could not register "${candidate.collection.id}".`,
      });
    }
  }
  return failures;
}
