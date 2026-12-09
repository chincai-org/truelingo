import { jlptLevelForCollectionId } from "./levels";
import type {
  ContentCategory,
  ContentFilter,
  ContentManifest,
  ContentManifestEntry,
} from "./types";

/**
 * Metadata for one collection. This is available before the collection's item
 * data is loaded, so cards, navigation, and counts never force a download.
 */
export interface CollectionSummary {
  readonly id: string;
  readonly languageId: string;
  readonly category: ContentCategory;
  readonly name: string;
  readonly description?: string;
  readonly source: "builtin" | "imported";
  readonly version: string;
  readonly attribution?: string;
  readonly license?: string;
  readonly itemCount: number;
  readonly level?: string;
}

export interface ContentCatalog {
  entry(collectionId: string): CollectionSummary | undefined;
  list(filter?: ContentFilter): readonly CollectionSummary[];
  itemCount(languageId?: string): number;
}

function summaryOf(entry: ContentManifestEntry): CollectionSummary {
  const level = jlptLevelForCollectionId(entry.id);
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
    itemCount: entry.itemCount ?? 0,
    ...(level === undefined ? {} : { level }),
  };
}

function matchesFilter(
  summary: CollectionSummary,
  filter: ContentFilter,
): boolean {
  if (
    filter.languageId !== undefined &&
    summary.languageId !== filter.languageId
  ) {
    return false;
  }
  if (filter.category !== undefined && summary.category !== filter.category) {
    return false;
  }
  if (filter.type !== undefined && summary.category !== filter.type) {
    return false;
  }
  if (filter.level !== undefined && summary.level !== filter.level) {
    return false;
  }
  // Collection summaries carry no item tags, so a tag filter matches nothing.
  if (filter.tag !== undefined) {
    return false;
  }
  return true;
}

/** Builds a catalog from an already validated manifest. */
export function createContentCatalog(
  manifest: ContentManifest,
): ContentCatalog {
  const entries = new Map<string, CollectionSummary>();
  for (const entry of manifest.collections) {
    entries.set(entry.id, summaryOf(entry));
  }

  return {
    entry(collectionId) {
      return entries.get(collectionId);
    },
    list(filter = {}) {
      return [...entries.values()].filter((summary) =>
        matchesFilter(summary, filter),
      );
    },
    itemCount(languageId) {
      let total = 0;
      for (const summary of entries.values()) {
        if (languageId === undefined || summary.languageId === languageId) {
          total += summary.itemCount;
        }
      }
      return total;
    },
  };
}
