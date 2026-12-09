import {
  contentPrimaryText,
  contentSearchText,
  contentSecondaryText,
} from "../content/describe";
import type { ContentRegistry } from "../content/registry";
import type { ContentCategory, ContentItem } from "../content/types";
import type { LanguageModule } from "../languages/types";

export interface ReferenceEntry {
  readonly item: ContentItem;
  readonly collectionName: string;
  readonly primary: string;
  readonly secondary: string;
  readonly foldedPrimary: string;
  readonly foldedSearch: string;
}

export interface ReferenceSearchOptions {
  readonly query?: string;
  readonly category?: ContentCategory;
  readonly limit?: number;
}

export interface ReferenceSearchResult {
  readonly entries: readonly ReferenceEntry[];
  readonly total: number;
  readonly truncated: boolean;
}

const DEFAULT_LIMIT = 40;
const MAX_LIMIT = 100;

function fold(language: LanguageModule, value: string): string {
  return (
    language.foldForSearch?.(value) ?? value.normalize("NFKC").toLowerCase()
  );
}

interface IndexCache {
  readonly revision: number;
  readonly languageId: string;
  readonly entries: readonly ReferenceEntry[];
}

const indexCache = new WeakMap<ContentRegistry, IndexCache>();

/**
 * Returns the cached index for the active language. A registry revision change
 * invalidates it, so imports and removals are visible without a reload.
 */
export function referenceIndex(
  registry: ContentRegistry,
  language: LanguageModule,
): readonly ReferenceEntry[] {
  const cached = indexCache.get(registry);
  if (
    cached !== undefined &&
    cached.revision === registry.revision &&
    cached.languageId === language.id
  ) {
    return cached.entries;
  }
  const entries = createReferenceIndex(registry, language);
  indexCache.set(registry, {
    revision: registry.revision,
    languageId: language.id,
    entries,
  });
  return entries;
}

/** Builds an uncached searchable reference index from installed content. */
export function createReferenceIndex(
  registry: ContentRegistry,
  language: LanguageModule,
): readonly ReferenceEntry[] {
  const entries: ReferenceEntry[] = [];
  // Only the active language is indexed: mixing scripts in one search makes
  // every result ambiguous.
  for (const collection of registry.list({ languageId: language.id })) {
    for (const item of registry.listItems(collection.id)) {
      const primary = contentPrimaryText(item);
      entries.push({
        item,
        collectionName: collection.name,
        primary,
        secondary: contentSecondaryText(item, language),
        foldedPrimary: fold(language, primary),
        foldedSearch: fold(language, contentSearchText(item)),
      });
    }
  }
  return entries;
}

function score(entry: ReferenceEntry, query: string): number {
  if (query.length === 0) {
    return 0;
  }
  if (entry.foldedPrimary === query) {
    return 3;
  }
  if (entry.foldedPrimary.startsWith(query)) {
    return 2;
  }
  return entry.foldedSearch.includes(query) ? 1 : -1;
}

export function searchReferences(
  index: readonly ReferenceEntry[],
  language: LanguageModule,
  options: ReferenceSearchOptions = {},
): ReferenceSearchResult {
  const query = fold(language, (options.query ?? "").trim());
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Math.round(options.limit ?? DEFAULT_LIMIT)),
  );
  const matches: { entry: ReferenceEntry; score: number; order: number }[] = [];

  for (const [order, entry] of index.entries()) {
    if (
      options.category !== undefined &&
      entry.item.type !== options.category
    ) {
      continue;
    }
    const matchScore = score(entry, query);
    if (matchScore < 0) {
      continue;
    }
    matches.push({ entry, score: matchScore, order });
  }

  matches.sort(
    (left, right) =>
      right.score - left.score ||
      left.entry.primary.localeCompare(right.entry.primary) ||
      left.order - right.order,
  );

  return {
    entries: matches.slice(0, limit).map((match) => match.entry),
    total: matches.length,
    truncated: matches.length > limit,
  };
}
