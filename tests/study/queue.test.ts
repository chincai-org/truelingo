import { describe, expect, it } from "vitest";
import { type QueueCandidate, selectStudyQueue } from "../../src/study/queue";
import {
  DEFAULT_STUDY_SETTINGS,
  type StudySettings,
} from "../../src/study/types";

const NOW = Date.parse("2026-01-01T00:00:00.000Z");
const MINUTE = 60_000;
const DAY = 86_400_000;

interface Item extends QueueCandidate {
  readonly order: number;
}

function item(itemId: string, collectionId: string, order: number): Item {
  return { itemId, collectionId, order };
}

const items: readonly Item[] = [
  item("a1", "a", 1),
  item("a2", "a", 2),
  item("a3", "a", 3),
  item("b1", "b", 4),
  item("b2", "b", 5),
  item("b3", "b", 6),
];

function settings(overrides: Partial<StudySettings> = {}): StudySettings {
  return {
    ...DEFAULT_STUDY_SETTINGS,
    shuffle: false,
    collectRandomly: false,
    ...overrides,
  };
}

function progress(
  itemId: string,
  dueOffsetMs: number | null,
  overrides: Partial<{
    status: "correct" | "incorrect";
    deferredNextSession: boolean;
  }> = {},
) {
  return {
    itemId,
    status: overrides.status ?? "incorrect",
    dueAt:
      dueOffsetMs === null ? null : new Date(NOW + dueOffsetMs).toISOString(),
    deferredNextSession: overrides.deferredNextSession ?? false,
  } as const;
}

function ids(cards: readonly { item: { itemId: string } }[]): string[] {
  return cards.map((card) => card.item.itemId);
}

describe("study queue selection", () => {
  it("returns unseen items in collection order when not randomized", () => {
    const cards = selectStudyQueue({
      items,
      collectionIds: ["a", "b"],
      progress: [],
      settings: settings(),
      now: NOW,
      limit: 10,
    });

    expect(ids(cards)).toEqual(["a1", "a2", "a3", "b1", "b2", "b3"]);
    expect(cards.every((card) => !card.seen)).toBe(true);
  });

  it("includes only due, non-deferred progress for the selected collections", () => {
    const cards = selectStudyQueue({
      items,
      collectionIds: ["a"],
      progress: [
        progress("a1", -1),
        progress("a2", 1),
        progress("a3", -1, { deferredNextSession: true }),
        progress("b1", -1),
      ],
      settings: settings(),
      now: NOW,
      limit: 10,
    });

    expect(ids(cards)).toEqual(["a1"]);
    expect(cards[0]?.seen).toBe(true);
    expect(cards[0]?.previousStatus).toBe("incorrect");
  });

  it("sorts due cards by due time when not randomized", () => {
    const cards = selectStudyQueue({
      items,
      collectionIds: ["a"],
      progress: [
        progress("a1", -1 * MINUTE),
        progress("a2", -3 * MINUTE),
        progress("a3", -2 * MINUTE),
      ],
      settings: settings(),
      now: NOW,
      limit: 10,
    });

    expect(ids(cards)).toEqual(["a2", "a3", "a1"]);
  });

  it("orders due cards across collections by due time", () => {
    const cards = selectStudyQueue({
      items,
      collectionIds: ["a", "b"],
      progress: [progress("a1", -1 * MINUTE), progress("b1", -5 * MINUTE)],
      settings: settings(),
      now: NOW,
      limit: 2,
    });

    expect(ids(cards)).toEqual(["b1", "a1"]);
  });

  it("never offers an item that has any progress as new", () => {
    const cards = selectStudyQueue({
      items,
      collectionIds: ["a"],
      progress: [
        progress("a1", DAY),
        progress("a2", null, { deferredNextSession: true }),
      ],
      settings: settings(),
      now: NOW,
      limit: 10,
    });

    expect(ids(cards)).toEqual(["a3"]);
  });

  it("combines due and new cards without duplicating an item", () => {
    const cards = selectStudyQueue({
      items,
      collectionIds: ["a"],
      progress: [progress("a1", -1)],
      settings: settings(),
      now: NOW,
      limit: 10,
    });

    expect(ids(cards)).toEqual(["a1", "a2", "a3"]);
    expect(cards.filter((card) => card.item.itemId === "a1")).toHaveLength(1);
  });

  it("respects excluded item IDs for due and new cards", () => {
    const cards = selectStudyQueue({
      items,
      collectionIds: ["a"],
      progress: [progress("a1", -1)],
      settings: settings(),
      now: NOW,
      limit: 10,
      excludedItemIds: ["a1", "a2"],
    });

    expect(ids(cards)).toEqual(["a3"]);
  });

  it("limits due cards and gives remaining slots to new cards", () => {
    const cards = selectStudyQueue({
      items,
      collectionIds: ["a"],
      progress: [progress("a1", -3), progress("a2", -2), progress("a3", -1)],
      settings: settings(),
      now: NOW,
      limit: 10,
    });

    expect(ids(cards)).toEqual(["a1", "a2", "a3"]);
  });

  it("keeps per-collection new-card limits for sequential collection", () => {
    const cards = selectStudyQueue({
      items,
      collectionIds: ["a", "b"],
      progress: [],
      settings: settings(),
      now: NOW,
      limit: 10,
    });

    expect(ids(cards)).toEqual(["a1", "a2", "a3", "b1", "b2", "b3"]);
  });

  it("caps sequential new cards across collections to the requested limit", () => {
    const many = [
      ...Array.from({ length: 15 }, (_, index) =>
        item(`a${index}`, "a", index),
      ),
      ...Array.from({ length: 15 }, (_, index) =>
        item(`b${index}`, "b", index),
      ),
    ];
    const cards = selectStudyQueue({
      items: many,
      collectionIds: ["a", "b"],
      progress: [],
      settings: settings(),
      now: NOW,
      limit: 10,
    });

    expect(cards).toHaveLength(10);
  });

  it("samples the final randomized batch to the requested limit", () => {
    const cards = selectStudyQueue({
      items,
      collectionIds: ["a", "b"],
      progress: [],
      settings: settings({ collectRandomly: true }),
      now: NOW,
      limit: 4,
      random: () => 0.5,
    });

    expect(cards).toHaveLength(4);
    expect(new Set(ids(cards)).size).toBe(4);
  });

  it("defaults the randomized batch to ten cards", () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      item(`a${index}`, "a", index),
    );
    const cards = selectStudyQueue({
      items: many,
      collectionIds: ["a"],
      progress: [],
      settings: settings({ collectRandomly: true }),
      now: NOW,
      random: () => 0.5,
    });

    expect(cards).toHaveLength(10);
  });

  it("shuffles sequential cards when shuffle is enabled", () => {
    const cards = selectStudyQueue({
      items,
      collectionIds: ["a"],
      progress: [],
      settings: settings({ shuffle: true }),
      now: NOW,
      limit: 10,
      random: () => 0,
    });

    expect(ids(cards)).not.toEqual(["a1", "a2", "a3"]);
    expect(new Set(ids(cards))).toEqual(new Set(["a1", "a2", "a3"]));
  });

  it("does not select progress from collections outside the study set", () => {
    const cards = selectStudyQueue({
      items,
      collectionIds: ["b"],
      progress: [progress("a1", -1), progress("b1", -1)],
      settings: settings(),
      now: NOW,
      limit: 10,
    });

    expect(ids(cards)).toEqual(["b1", "b2", "b3"]);
  });

  it("ignores malformed due dates instead of treating them as due", () => {
    const cards = selectStudyQueue({
      items,
      collectionIds: ["a"],
      progress: [
        {
          itemId: "a1",
          status: "incorrect",
          dueAt: "not-a-date",
          deferredNextSession: false,
        },
      ],
      settings: settings(),
      now: NOW,
      limit: 10,
    });

    expect(ids(cards)).toEqual(["a2", "a3"]);
  });
});
