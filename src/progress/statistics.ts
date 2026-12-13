import type { ContentRegistry } from "../content/registry";
import {
  CONTENT_CATEGORY_LABELS,
  type ContentCategory,
} from "../content/types";
import type { ProgressRecord, ReviewHistoryRecord } from "../storage/types";

export interface DailyActivity {
  /** Local calendar date in YYYY-MM-DD form. */
  readonly date: string;
  readonly reviews: number;
  readonly correct: number;
}

export interface CollectionProgress {
  readonly collectionId: string;
  readonly name: string;
  readonly category: ContentCategory;
  readonly total: number;
  readonly seen: number;
  readonly correct: number;
  readonly due: number;
}

export interface CategoryProgress {
  readonly category: ContentCategory;
  readonly label: string;
  readonly total: number;
  readonly seen: number;
  readonly correct: number;
  readonly due: number;
}

export interface WeakArea {
  readonly collectionId: string;
  readonly name: string;
  readonly reviews: number;
  readonly correct: number;
  /** Correct-review share between 0 and 1. */
  readonly accuracy: number;
}

export interface StudyStatistics {
  readonly totalReviews: number;
  readonly correctReviews: number;
  readonly accuracy: number | null;
  readonly reviewedItems: number;
  readonly activeDays: number;
  readonly currentStreak: number;
  readonly longestStreak: number;
  readonly dueReviews: number;
  readonly totalItems: number;
  readonly seenItems: number;
  readonly newItems: number;
  readonly dailyActivity: readonly DailyActivity[];
  readonly collections: readonly CollectionProgress[];
  readonly categories: readonly CategoryProgress[];
  readonly jlpt: readonly CollectionProgress[];
  readonly weakAreas: readonly WeakArea[];
}

export interface StatisticsInput {
  readonly content: ContentRegistry;
  readonly progress: readonly ProgressRecord[];
  readonly history: readonly ReviewHistoryRecord[];
  readonly now: number;
  /** Restricts statistics to one language. Omitted means every language. */
  readonly languageId?: string;
  /** Number of days in the daily activity series, including today. */
  readonly activityDays?: number;
}

const JLPT_COLLECTIONS = new Set([
  "jlpt-n5",
  "jlpt-n4",
  "jlpt-n3",
  "jlpt-n2",
  "jlpt-n1",
]);

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function dateKeyToUtc(key: string): number {
  const [year, month, day] = key.split("-").map(Number);
  return Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1);
}

export function shiftDateKey(key: string, days: number): string {
  const shifted = new Date(dateKeyToUtc(key) + days * 86_400_000);
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

function activityByDate(
  history: readonly ReviewHistoryRecord[],
): Map<string, DailyActivity> {
  const result = new Map<string, DailyActivity>();
  for (const record of history) {
    const timestamp = Date.parse(record.reviewedAt);
    if (Number.isNaN(timestamp)) {
      continue;
    }
    const date = localDateKey(new Date(timestamp));
    const existing = result.get(date);
    result.set(date, {
      date,
      reviews: (existing?.reviews ?? 0) + 1,
      correct: (existing?.correct ?? 0) + (record.result === "correct" ? 1 : 0),
    });
  }
  return result;
}

export function calculateStreaks(
  activity: ReadonlyMap<string, DailyActivity>,
  now: number,
): { readonly current: number; readonly longest: number } {
  if (activity.size === 0) {
    return { current: 0, longest: 0 };
  }

  const today = localDateKey(new Date(now));
  let cursor = today;
  if (!activity.has(cursor)) {
    cursor = shiftDateKey(cursor, -1);
  }
  let current = 0;
  while (activity.has(cursor)) {
    current += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  const keys = [...activity.keys()].sort(
    (left, right) => dateKeyToUtc(left) - dateKeyToUtc(right),
  );
  let longest = 1;
  let run = 1;
  for (let index = 1; index < keys.length; index += 1) {
    const previous = keys[index - 1];
    const next = keys[index];
    if (
      previous !== undefined &&
      next !== undefined &&
      shiftDateKey(previous, 1) === next
    ) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 1;
    }
  }

  return { current, longest };
}

function latestProgressByItem(
  progress: readonly ProgressRecord[],
): Map<string, ProgressRecord> {
  const result = new Map<string, ProgressRecord>();
  for (const record of progress) {
    const existing = result.get(record.itemId);
    if (
      existing === undefined ||
      Date.parse(record.updatedAt) >= Date.parse(existing.updatedAt)
    ) {
      result.set(record.itemId, record);
    }
  }
  return result;
}

function isDue(record: ProgressRecord, now: number): boolean {
  if (record.dueAt === null || record.deferredNextSession) {
    return false;
  }
  const due = Date.parse(record.dueAt);
  return !Number.isNaN(due) && due <= now;
}

export function calculateStatistics(input: StatisticsInput): StudyStatistics {
  const { content, history, now } = input;
  const activityDays = input.activityDays ?? 14;
  // Only the active language counts: another language's progress must not
  // inflate or skew this language's statistics.
  const scope =
    input.languageId === undefined
      ? content.list()
      : content.list({ languageId: input.languageId });

  const itemCollection = new Map<string, string>();
  for (const collection of scope) {
    for (const item of content.listItems(collection.id)) {
      itemCollection.set(item.id, collection.id);
    }
  }

  // History, streaks, and activity follow the same language scope as the
  // collections they are shown beside. Without this, switching to Russian
  // would still report Japanese reviews and streaks.
  const scopedHistory =
    input.languageId === undefined
      ? history
      : history.filter((record) => itemCollection.has(record.itemId));
  const activity = activityByDate(scopedHistory);
  const streaks = calculateStreaks(activity, now);
  const latest = latestProgressByItem(input.progress);

  const dueByCollection = new Map<string, number>();
  let dueReviews = 0;
  for (const record of input.progress) {
    if (!isDue(record, now)) {
      continue;
    }
    const collectionId = itemCollection.get(record.itemId);
    if (collectionId === undefined) {
      continue;
    }
    dueReviews += 1;
    dueByCollection.set(
      collectionId,
      (dueByCollection.get(collectionId) ?? 0) + 1,
    );
  }

  const collections: CollectionProgress[] = scope.map((collection) => {
    const items = content.listItems(collection.id);
    let seen = 0;
    let correct = 0;
    for (const item of items) {
      const record = latest.get(item.id);
      if (record === undefined) {
        continue;
      }
      seen += 1;
      if (record.status === "correct") {
        correct += 1;
      }
    }
    return {
      collectionId: collection.id,
      name: collection.name,
      category: collection.category,
      total: items.length,
      seen,
      correct,
      due: dueByCollection.get(collection.id) ?? 0,
    };
  });

  const categoryMap = new Map<ContentCategory, CategoryProgress>();
  for (const collection of collections) {
    const existing = categoryMap.get(collection.category);
    categoryMap.set(collection.category, {
      category: collection.category,
      label: CONTENT_CATEGORY_LABELS[collection.category],
      total: (existing?.total ?? 0) + collection.total,
      seen: (existing?.seen ?? 0) + collection.seen,
      correct: (existing?.correct ?? 0) + collection.correct,
      due: (existing?.due ?? 0) + collection.due,
    });
  }

  const reviewTotals = new Map<string, { reviews: number; correct: number }>();
  const reviewedItemIds = new Set<string>();
  let correctReviews = 0;
  for (const record of scopedHistory) {
    reviewedItemIds.add(record.itemId);
    if (record.result === "correct") {
      correctReviews += 1;
    }
    const collectionId = itemCollection.get(record.itemId);
    if (collectionId === undefined) {
      continue;
    }
    const existing = reviewTotals.get(collectionId) ?? {
      reviews: 0,
      correct: 0,
    };
    reviewTotals.set(collectionId, {
      reviews: existing.reviews + 1,
      correct: existing.correct + (record.result === "correct" ? 1 : 0),
    });
  }

  const weakAreas: WeakArea[] = [...reviewTotals.entries()]
    .flatMap(([collectionId, totals]) => {
      const collection = content.get(collectionId);
      if (collection === undefined) {
        return [];
      }
      return [
        {
          collectionId,
          name: collection.name,
          reviews: totals.reviews,
          correct: totals.correct,
          accuracy: totals.correct / totals.reviews,
        },
      ];
    })
    .sort(
      (left, right) =>
        left.accuracy - right.accuracy ||
        right.reviews - left.reviews ||
        left.name.localeCompare(right.name),
    )
    .slice(0, 5);

  const dailyActivity: DailyActivity[] = [];
  const today = localDateKey(new Date(now));
  for (let offset = activityDays - 1; offset >= 0; offset -= 1) {
    const date = shiftDateKey(today, -offset);
    dailyActivity.push(activity.get(date) ?? { date, reviews: 0, correct: 0 });
  }

  const totalItems = itemCollection.size;
  const seenItems = [...latest.keys()].filter((itemId) =>
    itemCollection.has(itemId),
  ).length;

  return {
    totalReviews: scopedHistory.length,
    correctReviews,
    accuracy:
      scopedHistory.length === 0 ? null : correctReviews / scopedHistory.length,
    reviewedItems: reviewedItemIds.size,
    activeDays: activity.size,
    currentStreak: streaks.current,
    longestStreak: streaks.longest,
    dueReviews,
    totalItems,
    seenItems,
    newItems: Math.max(totalItems - seenItems, 0),
    dailyActivity,
    collections,
    categories: [...categoryMap.values()],
    jlpt: collections.filter((collection) =>
      JLPT_COLLECTIONS.has(collection.collectionId),
    ),
    weakAreas,
  };
}
