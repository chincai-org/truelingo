import type { ContentRegistry } from "../content/registry";
import type { ContentItem } from "../content/types";
import { createUniqueId } from "../core/id";
import {
  getOrCreateDeviceId,
  pendingSyncMetadata,
  recordSyncDeletion,
  SCHEDULING_ALGORITHM_VERSION,
  SIMPLE_SCHEDULING_ALGORITHM,
  SRS_SCHEDULING_ALGORITHM,
} from "../storage/sync";
import type {
  ProgressRecord,
  StorageAdapter,
  StudySetRecord,
} from "../storage/types";
import { selectExercise } from "./exercises/generate";
import { createExerciseSource } from "./exercises/source";
import type { ExerciseSource } from "./exercises/types";
import { progressRecordId } from "./progress";
import { createStudyPromptFromSource, type StudyPrompt } from "./prompt";
import { selectStudyQueue } from "./queue";
import { scheduleReview } from "./scheduling";
import { normalizeStudySettings } from "./settings";
import type { StudyCard, StudyQueue, StudySettings, StudyStats } from "./types";

export class StudySetValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "StudySetValidationError";
  }
}

export interface StudySetInput {
  readonly name: string;
  readonly collectionIds: readonly string[];
  readonly settings: StudySettings;
}

export interface StudyQueueOptions {
  readonly limit?: number;
  readonly excludedItemIds?: readonly string[];
}

export interface StudyServiceOptions {
  readonly now?: () => number;
  readonly random?: () => number;
  readonly createId?: (prefix: string) => string;
}

export interface StudyService {
  list(): Promise<readonly StudySetRecord[]>;
  get(id: string): Promise<StudySetRecord | undefined>;
  create(input: StudySetInput): Promise<StudySetRecord>;
  update(id: string, input: StudySetInput): Promise<StudySetRecord>;
  remove(id: string): Promise<void>;
  resetProgress(id: string): Promise<void>;
  startSession(id: string): Promise<number>;
  getQueue(id: string, options?: StudyQueueOptions): Promise<StudyQueue>;
  review(id: string, itemId: string, correct: boolean): Promise<ProgressRecord>;
}

interface Candidate {
  readonly itemId: string;
  readonly collectionId: string;
  readonly item: ContentItem;
  readonly prompt: StudyPrompt;
  readonly source: ExerciseSource;
}

function validateName(name: unknown): string {
  if (typeof name !== "string") {
    throw new StudySetValidationError("Enter a study set name.");
  }
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > 100) {
    throw new StudySetValidationError(
      "Study set names must be between 1 and 100 characters.",
    );
  }
  return trimmed;
}

function validateCollectionIds(
  collectionIds: unknown,
  content: ContentRegistry,
): string[] {
  if (!Array.isArray(collectionIds) || collectionIds.length === 0) {
    throw new StudySetValidationError(
      "Choose at least one content collection.",
    );
  }

  const unique = new Set<string>();
  for (const value of collectionIds) {
    if (typeof value !== "string" || value.trim().length === 0) {
      throw new StudySetValidationError(
        "Collection IDs must be non-empty strings.",
      );
    }
    if (content.get(value) === undefined) {
      throw new StudySetValidationError(`Unknown collection "${value}".`);
    }
    unique.add(value);
  }

  return [...unique];
}

function validateInput(
  input: StudySetInput,
  content: ContentRegistry,
): StudySetInput {
  return {
    name: validateName(input.name),
    collectionIds: validateCollectionIds(input.collectionIds, content),
    settings: normalizeStudySettings(input.settings),
  };
}

export function createStudyService(
  storage: StorageAdapter,
  content: ContentRegistry,
  options: StudyServiceOptions = {},
): StudyService {
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const createId = options.createId ?? createUniqueId;
  let deviceId: Promise<string> | undefined;
  const reviewDeviceId = (): Promise<string> => {
    deviceId ??= getOrCreateDeviceId(storage);
    return deviceId;
  };

  async function requireStudySet(id: string): Promise<StudySetRecord> {
    const studySet = await storage.get("studySets", id);
    if (studySet === undefined) {
      throw new StudySetValidationError("Study set not found.");
    }
    return studySet;
  }

  async function itemsFor(studySet: StudySetRecord): Promise<Candidate[]> {
    const candidates: Candidate[] = [];
    for (const collectionId of studySet.collectionIds) {
      for (const item of content.listItems(collectionId)) {
        const source = createExerciseSource(item);
        if (source === undefined) {
          continue;
        }
        const prompt = createStudyPromptFromSource(source);
        if (prompt === undefined) {
          continue;
        }
        candidates.push({
          itemId: item.id,
          collectionId: item.collectionId,
          item,
          prompt,
          source,
        });
      }
    }
    return candidates;
  }

  async function progressFor(studySetId: string): Promise<ProgressRecord[]> {
    const all = await storage.getAll("progress");
    return all.filter((record) => record.studySetId === studySetId);
  }

  async function deleteProgress(
    studySetId: string,
    store: "progress" | "reviewHistory",
  ) {
    const records = await storage.getAll(store);
    for (const record of records) {
      if (record.studySetId === studySetId) {
        await storage.delete(store, record.id);
      }
    }
  }

  return {
    async list() {
      const studySets = await storage.getAll("studySets");
      return [...studySets].sort((left, right) =>
        left.createdAt.localeCompare(right.createdAt),
      );
    },

    get(id) {
      return storage.get("studySets", id);
    },

    async create(input) {
      const validated = validateInput(input, content);
      const timestamp = new Date(now()).toISOString();
      const studySet: StudySetRecord = {
        id: createId("study-set"),
        name: validated.name,
        collectionIds: validated.collectionIds,
        settings: validated.settings,
        sync: pendingSyncMetadata(),
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      await storage.put("studySets", studySet);
      return studySet;
    },

    async update(id, input) {
      const existing = await requireStudySet(id);
      const validated = validateInput(input, content);
      const studySet: StudySetRecord = {
        ...existing,
        name: validated.name,
        collectionIds: validated.collectionIds,
        settings: validated.settings,
        sync: pendingSyncMetadata(existing.sync),
        updatedAt: new Date(now()).toISOString(),
      };
      await storage.put("studySets", studySet);
      return studySet;
    },

    async remove(id) {
      await requireStudySet(id);
      // Record the tombstone before deleting so a later synchronization cannot
      // resurrect the study set and its progress on another device.
      await recordSyncDeletion(storage, {
        kind: "record",
        store: "studySets",
        targetId: id,
      });
      await storage.delete("studySets", id);
      await deleteProgress(id, "progress");
      await deleteProgress(id, "reviewHistory");
    },

    async resetProgress(id) {
      await requireStudySet(id);
      await recordSyncDeletion(storage, {
        kind: "reset",
        store: "progress",
        targetId: id,
      });
      await deleteProgress(id, "progress");
    },

    async startSession(id) {
      const studySet = await requireStudySet(id);
      const timestamp = new Date(now()).toISOString();
      const progress = await progressFor(studySet.id);
      let released = 0;

      for (const record of progress) {
        if (!record.deferredNextSession) {
          continue;
        }
        await storage.put("progress", {
          ...record,
          dueAt: timestamp,
          deferredNextSession: false,
          releasedAt: timestamp,
          sync: pendingSyncMetadata(record.sync),
          updatedAt: timestamp,
        });
        released += 1;
      }

      return released;
    },

    async getQueue(id, queueOptions = {}) {
      const studySet = await requireStudySet(id);
      const settings = normalizeStudySettings(studySet.settings);
      const candidates = await itemsFor(studySet);
      const progress = await progressFor(studySet.id);
      const currentIds = new Set(candidates.map((item) => item.itemId));
      const currentProgress = progress.filter((record) =>
        currentIds.has(record.itemId),
      );
      const selected = selectStudyQueue({
        items: candidates.map((candidate) => ({
          itemId: candidate.itemId,
          collectionId: candidate.collectionId,
        })),
        collectionIds: studySet.collectionIds,
        progress: currentProgress,
        settings,
        now: now(),
        ...(queueOptions.limit === undefined
          ? {}
          : { limit: queueOptions.limit }),
        ...(queueOptions.excludedItemIds === undefined
          ? {}
          : { excludedItemIds: queueOptions.excludedItemIds }),
        random,
      });

      const candidateByItem = new Map(
        candidates.map((candidate) => [candidate.itemId, candidate]),
      );
      const pool = candidates.map((candidate) => candidate.source);
      const cards: StudyCard[] = [];
      for (const card of selected) {
        const candidate = candidateByItem.get(card.item.itemId);
        if (candidate === undefined) {
          continue;
        }
        const exercise = selectExercise(
          candidate.source,
          [settings.exerciseType],
          { pool, random },
        );
        if (exercise === undefined) {
          continue;
        }
        cards.push({
          itemId: candidate.itemId,
          collectionId: candidate.collectionId,
          languageId: candidate.item.languageId,
          prompt: candidate.prompt.prompt,
          answers: candidate.prompt.answers,
          meaning: candidate.prompt.meaning,
          exercise,
          ...(candidate.prompt.answerType === undefined
            ? {}
            : { answerType: candidate.prompt.answerType }),
          ...(candidate.item.level === undefined
            ? {}
            : { level: candidate.item.level }),
          seen: card.seen,
          ...(card.previousStatus === undefined
            ? {}
            : { previousStatus: card.previousStatus }),
        });
      }

      const stats: StudyStats = {
        totalCards: candidates.length,
        seenCards: currentProgress.length,
        correctCards: currentProgress.filter(
          (record) => record.status === "correct",
        ).length,
      };
      const collectionNames = studySet.collectionIds
        .map((collectionId) => content.get(collectionId)?.name)
        .filter((name): name is string => name !== undefined);

      return {
        studySetId: studySet.id,
        studySetName: studySet.name,
        collectionNames,
        settings,
        cards,
        stats,
      };
    },

    async review(id, itemId, correct) {
      const studySet = await requireStudySet(id);
      const item = content.getItem(itemId);
      if (
        item === undefined ||
        !studySet.collectionIds.includes(item.collectionId)
      ) {
        throw new StudySetValidationError(
          "That learning item is not in this study set.",
        );
      }

      const timestamp = now();
      const isoTimestamp = new Date(timestamp).toISOString();
      const idForProgress = progressRecordId(studySet.id, itemId);
      const existing = await storage.get("progress", idForProgress);
      const settings = normalizeStudySettings(studySet.settings);
      const scheduled = scheduleReview(existing, correct, settings, timestamp);
      const progress: ProgressRecord = {
        id: idForProgress,
        studySetId: studySet.id,
        itemId,
        status: scheduled.status,
        dueAt: scheduled.dueAt,
        intervalDays: scheduled.intervalDays,
        easeFactor: scheduled.easeFactor,
        repetitions: scheduled.repetitions,
        lapses: scheduled.lapses,
        deferredNextSession: scheduled.deferredNextSession,
        lastReviewedAt: isoTimestamp,
        ...(existing?.releasedAt === undefined
          ? {}
          : { releasedAt: existing.releasedAt }),
        sync: pendingSyncMetadata(existing?.sync),
        updatedAt: isoTimestamp,
      };
      // Keep the progress record and its history entry in one transaction so
      // a failed write cannot leave the two stores out of sync.
      const deviceId = await reviewDeviceId();
      await storage.writeAll({
        progress: [progress],
        reviewHistory: [
          {
            id: createId("review"),
            studySetId: studySet.id,
            itemId,
            reviewedAt: isoTimestamp,
            result: correct ? "correct" : "incorrect",
            deviceId,
            schedulingAlgorithm:
              settings.reviewMode === "simple"
                ? SIMPLE_SCHEDULING_ALGORITHM
                : SRS_SCHEDULING_ALGORITHM,
            schedulingVersion: SCHEDULING_ALGORITHM_VERSION,
            settings,
          },
        ],
      });
      return progress;
    },
  };
}
