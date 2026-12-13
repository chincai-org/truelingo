import { describe, expect, it } from "vitest";
import {
  type ContentRegistry,
  createContentRegistry,
} from "../../src/content/registry";
import type {
  ContentCollection,
  KanjiLearningItem,
  VocabularyLearningItem,
} from "../../src/content/types";
import {
  calculateStatistics,
  calculateStreaks,
} from "../../src/progress/statistics";
import type {
  ProgressRecord,
  ReviewHistoryRecord,
} from "../../src/storage/types";

const NOW = new Date(2026, 0, 10, 12).getTime();

function vocabularyItem(
  id: string,
  collectionId: string,
  word: string,
): VocabularyLearningItem {
  return {
    id,
    languageId: "ja",
    type: "vocabulary",
    collectionId,
    tags: [],
    data: {
      word,
      reading: `${word}-reading`,
      meanings: [`${word}-meaning`],
    },
  };
}

function kanjiItem(id: string): KanjiLearningItem {
  return {
    id,
    languageId: "ja",
    type: "kanji",
    collectionId: "ja-kanji-test",
    tags: [],
    data: {
      character: "水",
      onyomi: ["スイ"],
      kunyomi: ["みず"],
      meanings: ["water"],
    },
  };
}

function registry(): ContentRegistry {
  const result = createContentRegistry();
  const vocabulary: ContentCollection<VocabularyLearningItem> = {
    id: "jlpt-n5",
    languageId: "ja",
    category: "vocabulary",
    name: "JLPT N5",
    source: "builtin",
    version: "1.0.0",
    items: [
      vocabularyItem("n5-1", "jlpt-n5", "駅"),
      vocabularyItem("n5-2", "jlpt-n5", "会う"),
    ],
  };
  const kanji: ContentCollection<KanjiLearningItem> = {
    id: "ja-kanji-test",
    languageId: "ja",
    category: "kanji",
    name: "Kanji test",
    source: "builtin",
    version: "1.0.0",
    items: [kanjiItem("kanji-1")],
  };
  result.register(vocabulary);
  result.register(kanji);
  return result;
}

function bilingualRegistry(): ContentRegistry {
  const result = registry();
  result.register({
    id: "ru-test",
    languageId: "ru",
    category: "vocabulary",
    name: "Russian test",
    source: "builtin",
    version: "1.0.0",
    items: [
      {
        id: "ru-1",
        languageId: "ru",
        type: "vocabulary",
        collectionId: "ru-test",
        tags: [],
        data: {
          word: "молоко",
          meanings: ["milk"],
        },
      },
    ],
  });
  return result;
}

function timestamp(month: number, day: number, hour = 12): string {
  return new Date(2026, month - 1, day, hour).toISOString();
}

function progress(
  id: string,
  itemId: string,
  options: {
    status?: "correct" | "incorrect";
    dueAt?: string | null;
    deferredNextSession?: boolean;
  } = {},
): ProgressRecord {
  return {
    id,
    studySetId: `set-${id}`,
    itemId,
    status: options.status ?? "correct",
    dueAt: options.dueAt === undefined ? timestamp(1, 20) : options.dueAt,
    intervalDays: 1,
    easeFactor: 2.5,
    repetitions: 1,
    lapses: 0,
    deferredNextSession: options.deferredNextSession ?? false,
    lastReviewedAt: timestamp(1, 10),
    updatedAt: timestamp(1, 10),
  };
}

function history(
  id: string,
  itemId: string,
  reviewedAt: string,
  result: "correct" | "incorrect",
): ReviewHistoryRecord {
  return {
    id,
    studySetId: `set-${id}`,
    itemId,
    reviewedAt,
    result,
    deviceId: "legacy",
    schedulingAlgorithm: "legacy",
    schedulingVersion: 0,
  };
}

function records() {
  return {
    progress: [
      progress("p1", "n5-1", { dueAt: timestamp(1, 10, 11) }),
      progress("p2", "n5-2", {
        status: "incorrect",
        dueAt: timestamp(1, 11),
      }),
      progress("p3", "kanji-1", {
        dueAt: timestamp(1, 10, 9),
        deferredNextSession: true,
      }),
    ],
    history: [
      history("h1", "n5-1", timestamp(12, 20), "correct"),
      history("h2", "n5-1", timestamp(1, 7), "correct"),
      history("h3", "n5-2", timestamp(1, 8), "incorrect"),
      history("h4", "n5-1", timestamp(1, 9), "correct"),
      history("h5", "kanji-1", timestamp(1, 10), "correct"),
    ],
  };
}

describe("learning statistics", () => {
  it("derives totals, accuracy, streaks, and due reviews from records", () => {
    const { progress: progressRecords, history: historyRecords } = records();
    const statistics = calculateStatistics({
      content: registry(),
      progress: progressRecords,
      history: historyRecords,
      now: NOW,
      activityDays: 3,
    });

    expect(statistics).toMatchObject({
      totalReviews: 5,
      correctReviews: 4,
      accuracy: 0.8,
      reviewedItems: 3,
      activeDays: 5,
      currentStreak: 4,
      longestStreak: 4,
      dueReviews: 1,
      totalItems: 3,
      seenItems: 3,
      newItems: 0,
    });
    expect(statistics.dailyActivity).toEqual([
      { date: "2026-01-08", reviews: 1, correct: 0 },
      { date: "2026-01-09", reviews: 1, correct: 1 },
      { date: "2026-01-10", reviews: 1, correct: 1 },
    ]);
  });

  it("breaks progress down by collection, category, and JLPT level", () => {
    const { progress: progressRecords, history: historyRecords } = records();
    const statistics = calculateStatistics({
      content: registry(),
      progress: progressRecords,
      history: historyRecords,
      now: NOW,
    });

    const jlpt = statistics.collections.find(
      (collection) => collection.collectionId === "jlpt-n5",
    );
    expect(jlpt).toMatchObject({
      name: "JLPT N5",
      category: "vocabulary",
      total: 2,
      seen: 2,
      correct: 1,
      due: 1,
    });

    expect(statistics.categories).toEqual([
      {
        category: "vocabulary",
        label: "Vocabulary",
        total: 2,
        seen: 2,
        correct: 1,
        due: 1,
      },
      {
        category: "kanji",
        label: "Kanji",
        total: 1,
        seen: 1,
        correct: 1,
        due: 0,
      },
    ]);
    expect(
      statistics.jlpt.map((collection) => collection.collectionId),
    ).toEqual(["jlpt-n5"]);
  });

  it("ranks weak areas from review history, not from guessed content", () => {
    const { progress: progressRecords, history: historyRecords } = records();
    const statistics = calculateStatistics({
      content: registry(),
      progress: progressRecords,
      history: historyRecords,
      now: NOW,
    });

    expect(statistics.weakAreas).toEqual([
      {
        collectionId: "jlpt-n5",
        name: "JLPT N5",
        reviews: 4,
        correct: 3,
        accuracy: 0.75,
      },
      {
        collectionId: "ja-kanji-test",
        name: "Kanji test",
        reviews: 1,
        correct: 1,
        accuracy: 1,
      },
    ]);
  });

  it("ignores progress for items that are no longer installed", () => {
    const { progress: progressRecords, history: historyRecords } = records();
    const statistics = calculateStatistics({
      content: registry(),
      progress: [
        ...progressRecords,
        progress("orphan", "removed-item", { dueAt: timestamp(1, 1) }),
      ],
      history: historyRecords,
      now: NOW,
    });

    expect(statistics.dueReviews).toBe(1);
    expect(statistics.seenItems).toBe(3);
    expect(statistics.newItems).toBe(0);
  });

  it("scopes reviews, streaks, and item totals to the active language", () => {
    const { progress: progressRecords, history: historyRecords } = records();
    const statistics = calculateStatistics({
      content: bilingualRegistry(),
      languageId: "ja",
      progress: [
        ...progressRecords,
        progress("ru-progress", "ru-1", { dueAt: timestamp(1, 11) }),
      ],
      history: [
        ...historyRecords,
        history("ru-history", "ru-1", timestamp(1, 10), "incorrect"),
      ],
      now: NOW,
      activityDays: 3,
    });

    expect(statistics).toMatchObject({
      totalReviews: 5,
      correctReviews: 4,
      reviewedItems: 3,
      totalItems: 3,
      seenItems: 3,
      newItems: 0,
      activeDays: 5,
      currentStreak: 4,
    });
    expect(
      statistics.collections.map((collection) => collection.collectionId),
    ).toEqual(["jlpt-n5", "ja-kanji-test"]);
    expect(statistics.dailyActivity).toEqual([
      { date: "2026-01-08", reviews: 1, correct: 0 },
      { date: "2026-01-09", reviews: 1, correct: 1 },
      { date: "2026-01-10", reviews: 1, correct: 1 },
    ]);
  });

  it("shows only the active language's totals after switching", () => {
    const statistics = calculateStatistics({
      content: bilingualRegistry(),
      languageId: "ru",
      progress: [
        progress("ja-progress", "n5-1", { dueAt: timestamp(1, 11) }),
        progress("ru-progress", "ru-1", {
          status: "incorrect",
          dueAt: timestamp(1, 9),
        }),
      ],
      history: [
        history("ja-history", "n5-1", timestamp(1, 9), "correct"),
        history("ru-history", "ru-1", timestamp(1, 10), "incorrect"),
      ],
      now: NOW,
      activityDays: 2,
    });

    expect(statistics).toMatchObject({
      totalReviews: 1,
      correctReviews: 0,
      accuracy: 0,
      reviewedItems: 1,
      totalItems: 1,
      seenItems: 1,
      newItems: 0,
      activeDays: 1,
      currentStreak: 1,
      longestStreak: 1,
      dueReviews: 1,
    });
    expect(statistics.collections).toEqual([
      {
        collectionId: "ru-test",
        name: "Russian test",
        category: "vocabulary",
        total: 1,
        seen: 1,
        correct: 0,
        due: 1,
      },
    ]);
    expect(statistics.dailyActivity).toEqual([
      { date: "2026-01-09", reviews: 0, correct: 0 },
      { date: "2026-01-10", reviews: 1, correct: 0 },
    ]);
  });

  it("returns an empty baseline instead of invented values", () => {
    const statistics = calculateStatistics({
      content: createContentRegistry(),
      progress: [],
      history: [],
      now: NOW,
      activityDays: 2,
    });

    expect(statistics).toMatchObject({
      totalReviews: 0,
      correctReviews: 0,
      accuracy: null,
      reviewedItems: 0,
      activeDays: 0,
      currentStreak: 0,
      longestStreak: 0,
      dueReviews: 0,
      totalItems: 0,
      seenItems: 0,
      newItems: 0,
      dailyActivity: [
        { date: "2026-01-09", reviews: 0, correct: 0 },
        { date: "2026-01-10", reviews: 0, correct: 0 },
      ],
      collections: [],
      categories: [],
      jlpt: [],
      weakAreas: [],
    });
  });
});

describe("streak counting", () => {
  it("counts a streak ending yesterday and keeps the longest run", () => {
    const activity = new Map(
      [
        "2026-01-01",
        "2026-01-02",
        "2026-01-03",
        "2026-01-08",
        "2026-01-09",
      ].map((date) => [date, { date, reviews: 1, correct: 1 }]),
    );

    expect(calculateStreaks(activity, NOW)).toEqual({
      current: 2,
      longest: 3,
    });
  });

  it("ignores gaps and starts at zero without activity", () => {
    expect(calculateStreaks(new Map(), NOW)).toEqual({
      current: 0,
      longest: 0,
    });
  });
});
