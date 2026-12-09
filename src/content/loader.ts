import {
  ContentRegistrationError,
  type ContentRegistry,
  createContentRegistry,
} from "./registry";
import type {
  ContentCollection,
  ContentManifest,
  ContentManifestEntry,
} from "./types";
import {
  type ContentIssue,
  ContentValidationError,
  validateCollection,
  validateManifest,
  validateRelatedItemReferences,
} from "./validation";

export const DEFAULT_CONTENT_LOAD_TIMEOUT_MS = 10_000;

export interface ContentSource {
  readonly manifest: unknown;
  load(entry: ContentManifestEntry): Promise<unknown>;
}

export interface ContentLoadFailure {
  readonly collectionId: string;
  readonly message: string;
  readonly issues?: readonly ContentIssue[];
}

export interface ContentLoadResult {
  readonly manifest: ContentManifest;
  readonly registry: ContentRegistry;
  readonly failures: readonly ContentLoadFailure[];
  readonly loadedCollectionIds: readonly string[];
}

export interface ContentLoadOptions {
  readonly knownMediaPaths?: ReadonlySet<string>;
  readonly timeoutMs?: number;
}

interface LoadedCollection {
  readonly entry: ContentManifestEntry;
  readonly collection: ContentCollection;
}

interface LoadAttempt {
  readonly entry: ContentManifestEntry;
  readonly raw?: unknown;
  readonly failure?: ContentLoadFailure;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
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
    message: `Could not load collection "${collectionId}": ${errorMessage(error)}`,
  };
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(message));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * Validates the manifest, then loads and validates every collection. One bad
 * collection is reported without preventing the rest of the application from
 * starting. An invalid manifest is fatal because discovery itself is broken.
 */
export async function loadContent(
  source: ContentSource,
  options: ContentLoadOptions = {},
): Promise<ContentLoadResult> {
  const manifest = validateManifest(source.manifest);
  const timeoutMs = options.timeoutMs ?? DEFAULT_CONTENT_LOAD_TIMEOUT_MS;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error("Content load timeout must be a positive finite number.");
  }

  const attempts = await Promise.all(
    manifest.collections.map(async (entry): Promise<LoadAttempt> => {
      try {
        const raw = await withTimeout(
          source.load(entry),
          timeoutMs,
          `Loading "${entry.id}" timed out after ${timeoutMs}ms.`,
        );
        return { entry, raw };
      } catch (error) {
        return { entry, failure: failureFromError(entry.id, error) };
      }
    }),
  );

  const failures: ContentLoadFailure[] = [];
  const validated: LoadedCollection[] = [];
  for (const attempt of attempts) {
    if (attempt.failure !== undefined) {
      failures.push(attempt.failure);
      continue;
    }
    try {
      validated.push({
        entry: attempt.entry,
        collection: validateCollection(attempt.raw, {
          manifestEntry: attempt.entry,
          knownMediaPaths: options.knownMediaPaths,
        }),
      });
    } catch (error) {
      failures.push(failureFromError(attempt.entry.id, error));
    }
  }

  // Register once to mirror production duplicate handling, then remove any
  // collection with dangling related-item references. Removing a collection
  // can invalidate references in another, so repeat until stable.
  const provisionalRegistry = createContentRegistry();
  let accepted: LoadedCollection[] = [];
  for (const candidate of validated) {
    try {
      provisionalRegistry.register(candidate.collection);
      accepted.push(candidate);
    } catch (error) {
      failures.push(failureFromError(candidate.entry.id, error));
    }
  }

  const relatedFailures: ContentLoadFailure[] = [];
  for (let pass = 0; pass <= accepted.length; pass += 1) {
    const knownItemIds = new Set<string>();
    for (const candidate of accepted) {
      for (const item of candidate.collection.items) {
        knownItemIds.add(item.id);
      }
    }

    const rejected = new Set<string>();
    for (const candidate of accepted) {
      try {
        validateRelatedItemReferences(candidate.collection, knownItemIds);
      } catch (error) {
        rejected.add(candidate.entry.id);
        relatedFailures.push(failureFromError(candidate.entry.id, error));
      }
    }

    if (rejected.size === 0) {
      break;
    }
    accepted = accepted.filter(
      (candidate) => !rejected.has(candidate.entry.id),
    );
  }

  const registry = createContentRegistry();
  const loadedCollectionIds: string[] = [];
  for (const candidate of accepted) {
    try {
      registry.register(candidate.collection);
      loadedCollectionIds.push(candidate.entry.id);
    } catch (error) {
      failures.push(failureFromError(candidate.entry.id, error));
    }
  }
  failures.push(...relatedFailures);

  return {
    manifest,
    registry,
    failures,
    loadedCollectionIds,
  };
}
