import { normalizeStudySettings } from "./settings";
import type { ProgressStatus, StudySettings } from "./types";

export interface QueueCandidate {
  readonly itemId: string;
  readonly collectionId: string;
}

export interface QueueProgress {
  readonly itemId: string;
  readonly status: ProgressStatus;
  readonly dueAt: string | null;
  readonly deferredNextSession: boolean;
}

export interface QueueCard<T extends QueueCandidate> {
  readonly item: T;
  readonly seen: boolean;
  readonly previousStatus?: ProgressStatus;
}

export interface QueueSelectionOptions<T extends QueueCandidate> {
  readonly items: readonly T[];
  readonly collectionIds: readonly string[];
  readonly progress: readonly QueueProgress[];
  readonly settings: StudySettings;
  readonly now: number;
  readonly limit?: number;
  readonly excludedItemIds?: readonly string[];
  readonly random?: () => number;
}

const PER_COLLECTION_POOL_LIMIT = 200;
const MAX_BATCH_LIMIT = 500;
const DEFAULT_BATCH_LIMIT = 10;

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [
      result[swapIndex] as T,
      result[index] as T,
    ];
  }
  return result;
}

function sample<T>(
  items: readonly T[],
  count: number,
  random: () => number,
): T[] {
  return shuffle(items, random).slice(0, Math.max(0, count));
}

function dueTime(progress: QueueProgress): number {
  if (progress.dueAt === null) {
    return Number.POSITIVE_INFINITY;
  }
  const parsed = Date.parse(progress.dueAt);
  return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
}

/**
 * Port of the original study-set queue query. Items are grouped by collection,
 * progress is sparse, and excluded IDs are the current batch or explicit
 * exclusions. `random` is injectable so scheduling/queue tests stay stable.
 */
export function selectStudyQueue<T extends QueueCandidate>(
  options: QueueSelectionOptions<T>,
): readonly QueueCard<T>[] {
  if (!Number.isFinite(options.now)) {
    throw new TypeError("Queue selection requires a finite timestamp.");
  }

  const settings = normalizeStudySettings(options.settings);
  const random = options.random ?? Math.random;
  const excluded = new Set(options.excludedItemIds ?? []);
  const collectionOrder = new Map(
    options.collectionIds.map((id, index) => [id, index]),
  );
  const progressByItem = new Map(
    options.progress.map((record) => [record.itemId, record]),
  );

  const candidates = options.items
    .filter((item) => collectionOrder.has(item.collectionId))
    .sort((left, right) => {
      const leftOrder = collectionOrder.get(left.collectionId) ?? 0;
      const rightOrder = collectionOrder.get(right.collectionId) ?? 0;
      return leftOrder - rightOrder;
    });

  const byCollection = new Map<string, T[]>();
  for (const item of candidates) {
    const group = byCollection.get(item.collectionId);
    if (group === undefined) {
      byCollection.set(item.collectionId, [item]);
    } else {
      group.push(item);
    }
  }

  const requestedLimit =
    options.limit !== undefined && options.limit > 0
      ? Math.min(MAX_BATCH_LIMIT, Math.floor(options.limit))
      : null;
  const reviewLimit = requestedLimit ?? MAX_BATCH_LIMIT;
  const newLimit = requestedLimit ?? MAX_BATCH_LIMIT;

  const dueItems = candidates.filter((item) => {
    if (excluded.has(item.itemId)) {
      return false;
    }
    const record = progressByItem.get(item.itemId);
    return (
      record !== undefined &&
      !record.deferredNextSession &&
      record.dueAt !== null &&
      dueTime(record) <= options.now
    );
  });

  let selectedDue: T[];
  if (settings.collectRandomly) {
    const dueIds = new Set(dueItems.map((item) => item.itemId));
    const duePools: T[] = [];
    for (const collectionId of options.collectionIds) {
      const group = byCollection.get(collectionId) ?? [];
      const due = group.filter((item) => dueIds.has(item.itemId));
      duePools.push(...sample(due, PER_COLLECTION_POOL_LIMIT, random));
    }
    selectedDue = sample(duePools, reviewLimit, random);
  } else {
    selectedDue = [...dueItems]
      .sort((left, right) => {
        const leftRecord = progressByItem.get(left.itemId);
        const rightRecord = progressByItem.get(right.itemId);
        if (leftRecord === undefined || rightRecord === undefined) {
          return 0;
        }
        return dueTime(leftRecord) - dueTime(rightRecord);
      })
      .slice(0, reviewLimit);
  }

  const dueIds = new Set(selectedDue.map((item) => item.itemId));
  const knownIds = new Set(progressByItem.keys());
  const remainingNewLimit = settings.collectRandomly
    ? newLimit
    : requestedLimit === null
      ? MAX_BATCH_LIMIT
      : Math.max(0, requestedLimit - selectedDue.length);

  const newPools: T[] = [];
  for (const collectionId of options.collectionIds) {
    const group = byCollection.get(collectionId) ?? [];
    const available = group.filter(
      (item) =>
        !knownIds.has(item.itemId) &&
        !dueIds.has(item.itemId) &&
        !excluded.has(item.itemId),
    );

    if (settings.collectRandomly) {
      newPools.push(...sample(available, PER_COLLECTION_POOL_LIMIT, random));
    } else {
      newPools.push(...available.slice(0, remainingNewLimit));
    }
  }

  const selectedNew = settings.collectRandomly
    ? sample(newPools, remainingNewLimit, random)
    : newPools.slice(0, remainingNewLimit);

  let cards: QueueCard<T>[] = [
    ...selectedDue.map((item) => {
      const record = progressByItem.get(item.itemId);
      return {
        item,
        seen: true,
        ...(record === undefined ? {} : { previousStatus: record.status }),
      };
    }),
    ...selectedNew.map((item) => ({ item, seen: false })),
  ];

  if (settings.collectRandomly) {
    cards = sample(cards, requestedLimit ?? DEFAULT_BATCH_LIMIT, random);
  }
  if (settings.shuffle) {
    cards = shuffle(cards, random);
  }

  return cards;
}
