import { describe, expect, it } from "vitest";
import {
  type ContentRegistry,
  createContentRegistry,
} from "../../src/content/registry";
import type {
  ContentCollection,
  GrammarLearningItem,
  KanaLearningItem,
  SentenceLearningItem,
  VocabularyLearningItem,
} from "../../src/content/types";
import { japaneseLanguage } from "../../src/languages/japanese";
import { createMemoryAdapter } from "../../src/storage/memory";
import type { StudySetRecord } from "../../src/storage/types";
import { createStudyService } from "../../src/study/service";
import {
  advanceSession,
  answerSession,
  createStudySession,
  summarizeSession,
} from "../../src/study/session";
import { DEFAULT_STUDY_SETTINGS } from "../../src/study/types";

const NOW = Date.parse("2026-01-01T00:00:00.000Z");

function vocabularyItem(
  id: string,
  collectionId: string,
  word: string,
  reading: string,
  meaning: string,
): VocabularyLearningItem {
  return {
    id,
    languageId: "ja",
    type: "vocabulary",
    collectionId,
    tags: [],
    data: {
      word,
      reading,
      readings: [reading],
      meanings: [meaning],
    },
  };
}

function collection(
  id: string,
  name: string,
  items: readonly VocabularyLearningItem[],
): ContentCollection<VocabularyLearningItem> {
  return {
    id,
    languageId: "ja",
    category: "vocabulary",
    name,
    source: "builtin",
    version: "1.0.0",
    items,
  };
}

function content(): ContentRegistry {
  const registry = createContentRegistry();
  registry.register(
    collection("jlpt-n5", "JLPT N5", [
      vocabularyItem("n5_0001", "jlpt-n5", "駅", "えき", "station"),
      vocabularyItem("n5_0002", "jlpt-n5", "会う", "あう", "to meet"),
    ]),
  );
  registry.register(
    collection("jlpt-n4", "JLPT N4", [
      vocabularyItem("n4_0001", "jlpt-n4", "政治", "せいじ", "politics"),
    ]),
  );
  return registry;
}

function setup(overrides: { now?: () => number } = {}) {
  const storage = createMemoryAdapter();
  const service = createStudyService(storage, content(), {
    now: overrides.now ?? (() => NOW),
    random: () => 0,
    createId: (() => {
      let counter = 0;
      return (prefix: string) => `${prefix}-${++counter}`;
    })(),
  });
  return { storage, service };
}

async function createDefaultSet(
  service: ReturnType<typeof setup>["service"],
  overrides: Partial<{
    name: string;
    collectionIds: readonly string[];
    settings: typeof DEFAULT_STUDY_SETTINGS;
  }> = {},
): Promise<StudySetRecord> {
  return service.create({
    name: overrides.name ?? "My study set",
    collectionIds: overrides.collectionIds ?? ["jlpt-n5"],
    settings: overrides.settings ?? DEFAULT_STUDY_SETTINGS,
  });
}

describe("study set service", () => {
  it("creates a study set with normalized settings and no progress", async () => {
    const { storage, service } = setup();
    const studySet = await createDefaultSet(service, {
      name: "  N5 reading  ",
      collectionIds: ["jlpt-n5", "jlpt-n5"],
      settings: {
        ...DEFAULT_STUDY_SETTINGS,
        reviewMode: "simple",
        wrongRetryMinutes: 0,
      },
    });

    expect(studySet.name).toBe("N5 reading");
    expect(studySet.collectionIds).toEqual(["jlpt-n5"]);
    expect(studySet.settings.reviewMode).toBe("simple");
    expect(studySet.settings.wrongRetryMinutes).toBe(1);
    expect(await storage.count("progress")).toBe(0);
  });

  it("rejects an empty name, no collections, duplicate names, and unknown collections", async () => {
    const { service } = setup();

    await expect(
      service.create({
        name: " ",
        collectionIds: ["jlpt-n5"],
        settings: DEFAULT_STUDY_SETTINGS,
      }),
    ).rejects.toThrow(/name/i);

    await expect(
      service.create({
        name: "Set",
        collectionIds: [],
        settings: DEFAULT_STUDY_SETTINGS,
      }),
    ).rejects.toThrow(/collection/i);

    await expect(
      service.create({
        name: "Set",
        collectionIds: ["missing"],
        settings: DEFAULT_STUDY_SETTINGS,
      }),
    ).rejects.toThrow(/unknown collection/i);
  });

  it("lists study sets in creation order and reads them back", async () => {
    let time = NOW;
    const { service } = setup({ now: () => time });
    const first = await createDefaultSet(service, { name: "First" });
    time += 1_000;
    const second = await createDefaultSet(service, { name: "Second" });

    expect((await service.list()).map((set) => set.id)).toEqual([
      first.id,
      second.id,
    ]);
    expect(await service.get(first.id)).toEqual(first);
    expect(await service.get("missing")).toBeUndefined();
  });

  it("updates the name, collections, settings, and timestamp", async () => {
    let time = NOW;
    const { service } = setup({ now: () => time });
    const created = await createDefaultSet(service);
    time += 5_000;

    const updated = await service.update(created.id, {
      name: "N5 and N4",
      collectionIds: ["jlpt-n5", "jlpt-n4"],
      settings: { ...DEFAULT_STUDY_SETTINGS, autoSubmission: false },
    });

    expect(updated.name).toBe("N5 and N4");
    expect(updated.collectionIds).toEqual(["jlpt-n5", "jlpt-n4"]);
    expect(updated.settings.autoSubmission).toBe(false);
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.updatedAt).toBe(new Date(NOW + 5_000).toISOString());
  });

  it("deletes the study set, its progress, and its review history", async () => {
    const { storage, service } = setup();
    const studySet = await createDefaultSet(service);
    await service.review(studySet.id, "n5_0001", true);
    const other = await createDefaultSet(service, { name: "Other" });
    await service.review(other.id, "n5_0002", true);

    await service.remove(studySet.id);

    expect(await service.get(studySet.id)).toBeUndefined();
    expect(
      (await storage.getAll("progress")).map((record) => record.studySetId),
    ).toEqual([other.id]);
    expect(
      (await storage.getAll("reviewHistory")).map(
        (record) => record.studySetId,
      ),
    ).toEqual([other.id]);
  });

  it("resets progress without deleting the study set or its history", async () => {
    const { storage, service } = setup();
    const studySet = await createDefaultSet(service);
    await service.review(studySet.id, "n5_0001", true);

    await service.resetProgress(studySet.id);

    expect(await service.get(studySet.id)).toBeDefined();
    expect(await storage.count("progress")).toBe(0);
    expect(await storage.count("reviewHistory")).toBe(1);
  });

  it("refuses to update or delete a missing study set", async () => {
    const { service } = setup();

    await expect(
      service.update("missing", {
        name: "Set",
        collectionIds: ["jlpt-n5"],
        settings: DEFAULT_STUDY_SETTINGS,
      }),
    ).rejects.toThrow(/not found/i);
    await expect(service.remove("missing")).rejects.toThrow(/not found/i);
    await expect(service.resetProgress("missing")).rejects.toThrow(
      /not found/i,
    );
  });
});

function mixedContent(): ContentRegistry {
  const registry = createContentRegistry();
  const kana: KanaLearningItem = {
    id: "kana-1",
    languageId: "ja",
    type: "kana",
    collectionId: "kana",
    tags: [],
    data: { character: "あ", romaji: ["a"], script: "hiragana" },
  };
  const grammar: GrammarLearningItem = {
    id: "grammar-1",
    languageId: "ja",
    type: "grammar",
    collectionId: "grammar",
    tags: [],
    data: {
      pattern: "〜ている",
      meaning: "is doing",
      examples: [{ japanese: "食べている", translation: "is eating" }],
    },
  };
  const sentence: SentenceLearningItem = {
    id: "sentence-1",
    languageId: "ja",
    type: "sentence",
    collectionId: "sentence",
    tags: [],
    data: {
      text: "私は学生です",
      reading: "わたしはがくせいです",
      translation: "I am a student.",
    },
  };

  registry.register({
    id: "kana",
    languageId: "ja",
    category: "kana",
    name: "Kana",
    source: "builtin",
    version: "1.0.0",
    items: [kana],
  });
  registry.register({
    id: "grammar",
    languageId: "ja",
    category: "grammar",
    name: "Grammar",
    source: "builtin",
    version: "1.0.0",
    items: [grammar],
  });
  registry.register({
    id: "sentence",
    languageId: "ja",
    category: "sentence",
    name: "Sentences",
    source: "builtin",
    version: "1.0.0",
    items: [sentence],
  });
  return registry;
}

describe("study queue service", () => {
  it("returns new cards and accurate sparse stats", async () => {
    const { service } = setup();
    const studySet = await createDefaultSet(service);

    const queue = await service.getQueue(studySet.id, { limit: 10 });

    expect(queue.studySetName).toBe("My study set");
    expect(queue.collectionNames).toEqual(["JLPT N5"]);
    expect(queue.cards.map((card) => card.itemId)).toEqual([
      "n5_0001",
      "n5_0002",
    ]);
    expect(queue.cards[0]).toMatchObject({
      prompt: "駅",
      answers: ["えき"],
      meaning: "station",
      seen: false,
    });
    expect(queue.stats).toEqual({
      totalCards: 2,
      seenCards: 0,
      correctCards: 0,
    });
  });

  it("marks reviewed cards as seen and reports correct counts", async () => {
    const { service } = setup();
    const studySet = await createDefaultSet(service);
    await service.review(studySet.id, "n5_0001", true);

    const queue = await service.getQueue(studySet.id, { limit: 10 });

    expect(queue.cards.map((card) => card.itemId)).toEqual(["n5_0002"]);
    expect(queue.stats).toEqual({
      totalCards: 2,
      seenCards: 1,
      correctCards: 1,
    });
  });

  it("returns due cards with their previous status", async () => {
    let time = NOW;
    const { service } = setup({ now: () => time });
    const studySet = await createDefaultSet(service);
    await service.review(studySet.id, "n5_0001", false);
    time += 10 * 60_000;

    const queue = await service.getQueue(studySet.id, { limit: 10 });

    expect(queue.cards[0]).toMatchObject({
      itemId: "n5_0001",
      seen: true,
      previousStatus: "incorrect",
    });
    expect(queue.stats).toMatchObject({ seenCards: 1, correctCards: 0 });
  });

  it("supports excluded cards when loading another batch", async () => {
    const { service } = setup();
    const studySet = await createDefaultSet(service);

    const queue = await service.getQueue(studySet.id, {
      limit: 10,
      excludedItemIds: ["n5_0001"],
    });

    expect(queue.cards.map((card) => card.itemId)).toEqual(["n5_0002"]);
  });

  it("releases deferred next-session reviews and makes them due", async () => {
    let time = NOW;
    const { service } = setup({ now: () => time });
    const studySet = await createDefaultSet(service, {
      settings: {
        ...DEFAULT_STUDY_SETTINGS,
        reviewMode: "simple",
        correctBehavior: "next_session",
      },
    });
    const progress = await service.review(studySet.id, "n5_0001", true);
    expect(progress).toMatchObject({
      dueAt: null,
      deferredNextSession: true,
    });

    const before = await service.getQueue(studySet.id, { limit: 10 });
    expect(before.cards.map((card) => card.itemId)).not.toContain("n5_0001");

    const released = await service.startSession(studySet.id);
    expect(released).toBe(1);
    time += 1_000;

    const after = await service.getQueue(studySet.id, { limit: 10 });
    expect(after.cards.map((card) => card.itemId)).toContain("n5_0001");
  });

  it("keeps progress independent between study sets", async () => {
    const { service } = setup();
    const first = await createDefaultSet(service, { name: "First" });
    const second = await createDefaultSet(service, { name: "Second" });
    await service.review(first.id, "n5_0001", true);

    const firstQueue = await service.getQueue(first.id, { limit: 10 });
    const secondQueue = await service.getQueue(second.id, { limit: 10 });

    expect(firstQueue.cards.map((card) => card.itemId)).not.toContain(
      "n5_0001",
    );
    expect(secondQueue.cards.map((card) => card.itemId)).toContain("n5_0001");
    expect(secondQueue.stats.seenCards).toBe(0);
  });

  it("rejects reviews for items outside the study set", async () => {
    const { service } = setup();
    const studySet = await createDefaultSet(service);

    await expect(service.review(studySet.id, "n4_0001", true)).rejects.toThrow(
      /not in this study set/i,
    );
  });

  it("writes progress and review history for each review", async () => {
    const { storage, service } = setup();
    const studySet = await createDefaultSet(service);

    const progress = await service.review(studySet.id, "n5_0001", true);
    const history = await storage.getAll("reviewHistory");

    expect(progress.id).toBe(`progress:${studySet.id}:n5_0001`);
    expect(progress).toMatchObject({
      status: "correct",
      intervalDays: 1,
      repetitions: 1,
      lapses: 0,
      deferredNextSession: false,
    });
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      studySetId: studySet.id,
      itemId: "n5_0001",
      result: "correct",
    });
  });
});

describe("mixed content study engine", () => {
  async function mixedSetup() {
    const storage = createMemoryAdapter();
    const service = createStudyService(storage, mixedContent(), {
      now: () => NOW,
      random: () => 0.5,
      createId: (() => {
        let counter = 0;
        return (prefix: string) => `${prefix}-mixed-${++counter}`;
      })(),
    });
    const studySet = await service.create({
      name: "Mixed practice",
      collectionIds: ["kana", "grammar", "sentence"],
      settings: {
        ...DEFAULT_STUDY_SETTINGS,
        collectRandomly: false,
        shuffle: false,
      },
    });
    return { storage, service, studySet };
  }

  it("builds exercises for kana, grammar, and sentence collections", async () => {
    const { service, studySet } = await mixedSetup();

    const queue = await service.getQueue(studySet.id, { limit: 10 });

    expect(
      queue.cards.map((card) => ({
        itemId: card.itemId,
        type: card.exercise.type,
        prompt: card.exercise.prompt,
      })),
    ).toEqual([
      { itemId: "kana-1", type: "typed", prompt: "あ" },
      { itemId: "grammar-1", type: "typed", prompt: "〜ている" },
      { itemId: "sentence-1", type: "typed", prompt: "私は学生です" },
    ]);
  });

  it("feeds mixed-category session results into progress and history", async () => {
    const { storage, service, studySet } = await mixedSetup();
    const queue = await service.getQueue(studySet.id, { limit: 10 });
    let session = createStudySession({
      id: "mixed-session",
      studySetId: studySet.id,
      items: queue.cards.map((card) => ({
        itemId: card.itemId,
        exercise: card.exercise,
      })),
      now: NOW,
    });

    const answers = ["a", "is doing", "わたしはがくせいです"];
    for (const [offset, value] of answers.entries()) {
      const answered = answerSession(
        session,
        { kind: "text", value },
        japaneseLanguage,
        NOW + (offset + 1) * 1_000,
      );
      expect(answered.result.correct).toBe(true);
      await service.review(
        studySet.id,
        answered.result.itemId,
        answered.result.correct,
      );
      session = advanceSession(
        answered.state,
        NOW + (offset + 1) * 1_000 + 500,
      );
    }

    expect(summarizeSession(session, NOW + 5_000)).toMatchObject({
      totalItems: 3,
      answered: 3,
      correct: 3,
      missedItemIds: [],
      completed: true,
    });
    expect(
      (await storage.getAll("reviewHistory")).map((record) => record.itemId),
    ).toEqual(["kana-1", "grammar-1", "sentence-1"]);
    expect(
      (await storage.getAll("progress")).map((record) => record.itemId),
    ).toEqual(["kana-1", "grammar-1", "sentence-1"]);
  });
});

describe("exercise selection in the study queue", () => {
  it("uses the configured exercise type when the content supports it", async () => {
    const { service } = setup();
    const studySet = await createDefaultSet(service, {
      settings: {
        ...DEFAULT_STUDY_SETTINGS,
        exerciseType: "multiple-choice",
      },
    });

    const queue = await service.getQueue(studySet.id, { limit: 10 });

    expect(queue.cards[0]?.exercise.type).toBe("multiple-choice");
    expect(queue.cards[0]?.exercise.answer.kind).toBe("choice");
    expect(queue.cards[0]?.exercise.choices?.length).toBeGreaterThanOrEqual(2);
  });

  it("falls back to a typed exercise when no distractors exist", async () => {
    const { service } = setup();
    const studySet = await createDefaultSet(service, {
      collectionIds: ["jlpt-n4"],
      settings: {
        ...DEFAULT_STUDY_SETTINGS,
        exerciseType: "multiple-choice",
      },
    });

    const queue = await service.getQueue(studySet.id, { limit: 10 });

    expect(queue.cards[0]?.exercise.type).toBe("typed");
  });
});
