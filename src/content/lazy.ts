import {
  type CollectionSummary,
  type ContentCatalog,
  createContentCatalog,
} from "./catalog";
import type { ContentLoadFailure, ContentLoadOptions } from "./loader";
import {
  ContentRegistrationError,
  type ContentRegistry,
  createContentRegistry,
} from "./registry";
import type { ContentManifest, ContentManifestEntry } from "./types";
import {
  ContentValidationError,
  validateCollection,
  validateManifest,
} from "./validation";

export interface LazyContentSource {
  readonly manifest: unknown;
  load(entry: ContentManifestEntry): Promise<unknown>;
}

export interface LazyContentStore {
  readonly catalog: ContentCatalog;
  readonly registry: ContentRegistry;
  /** Loads one collection unless it is already registered. */
  ensure(collectionId: string): Promise<void>;
  /** Loads every collection for one language. */
  ensureLanguage(languageId: string): Promise<void>;
  /** Loads every manifest collection. Used by validation and tests. */
  ensureAll(): Promise<void>;
  /** Returns the live failure list; entries are appended as loads fail. */
  failures(): ContentLoadFailure[];
  summary(collectionId: string): CollectionSummary | undefined;
}

function failureFromError(
  collectionId: string,
  error: unknown,
): ContentLoadFailure {
  if (error instanceof ContentValidationError) {
    return {
      collectionId,
      message: error.message,
      issues: error.issues,
    };
  }
  if (error instanceof ContentRegistrationError) {
    return { collectionId, message: error.message };
  }
  return {
    collectionId,
    message: `Could not load collection "${collectionId}": ${
      error instanceof Error ? error.message : String(error)
    }`,
  };
}

/**
 * Loads built-in collections on demand. Startup only validates the manifest,
 * so a route pays for the collections it actually displays. Cross-collection
 * related-item validation runs in the eager loader and the content validator,
 * not here: a related collection may legitimately not be loaded yet.
 */
export function createLazyContentStore(
  source: LazyContentSource,
  options: ContentLoadOptions = {},
): LazyContentStore {
  const manifest: ContentManifest = validateManifest(source.manifest);
  const entries = new Map(
    manifest.collections.map((entry) => [entry.id, entry]),
  );
  const registry = createContentRegistry();
  const catalog = createContentCatalog(manifest);
  const pending = new Map<string, Promise<void>>();
  const failures: ContentLoadFailure[] = [];

  const load = async (entry: ContentManifestEntry): Promise<void> => {
    try {
      const raw = await source.load(entry);
      const collection = validateCollection(raw, {
        manifestEntry: entry,
        ...(options.knownMediaPaths === undefined
          ? {}
          : { knownMediaPaths: options.knownMediaPaths }),
      });
      registry.register(collection);
    } catch (error) {
      // Keep one entry per collection so repeated route visits do not inflate
      // the "load problems" count.
      const index = failures.findIndex(
        (failure) => failure.collectionId === entry.id,
      );
      const failure = failureFromError(entry.id, error);
      if (index === -1) {
        failures.push(failure);
      } else {
        failures[index] = failure;
      }
    }
  };

  const ensure = async (collectionId: string): Promise<void> => {
    if (registry.get(collectionId) !== undefined) {
      return;
    }
    const existing = pending.get(collectionId);
    if (existing !== undefined) {
      await existing;
      return;
    }
    const entry = entries.get(collectionId);
    if (entry === undefined) {
      return;
    }
    const attempt = load(entry).finally(() => {
      pending.delete(collectionId);
    });
    pending.set(collectionId, attempt);
    await attempt;
  };

  return {
    catalog,
    registry,
    ensure,
    async ensureLanguage(languageId) {
      await Promise.all(
        manifest.collections
          .filter((entry) => entry.languageId === languageId)
          .map((entry) => ensure(entry.id)),
      );
    },
    async ensureAll() {
      await Promise.all(manifest.collections.map((entry) => ensure(entry.id)));
    },
    failures() {
      return failures;
    },
    summary(collectionId) {
      return catalog.entry(collectionId);
    },
  };
}
