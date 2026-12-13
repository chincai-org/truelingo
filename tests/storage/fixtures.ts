import {
  LEGACY_DEVICE_ID,
  LEGACY_SCHEDULING_ALGORITHM,
  LEGACY_SCHEDULING_VERSION,
} from "../../src/storage/sync";
import type { StoreName, StoreRecordMap } from "../../src/storage/types";
import { DEFAULT_STUDY_SETTINGS } from "../../src/study/types";

const TIMESTAMP = "2026-01-01T00:00:00.000Z";

/**
 * Builds a valid record for every store. The variant lets tests change the
 * payload while keeping the same ID so overwrite behavior is observable.
 */
export function recordFor<K extends StoreName>(
  store: K,
  id: string,
  variant = 1,
): StoreRecordMap[K] {
  const label = variant === 1 ? id : `${id}-v${variant}`;

  switch (store) {
    case "studySets":
      return {
        id,
        name: `Study set ${label}`,
        collectionIds: [`collection-${label}`],
        settings: DEFAULT_STUDY_SETTINGS,
        createdAt: TIMESTAMP,
        updatedAt: TIMESTAMP,
      } as unknown as StoreRecordMap[K];
    case "progress":
      return {
        id,
        studySetId: `set-${label}`,
        itemId: `item-${label}`,
        status: "correct",
        dueAt: TIMESTAMP,
        intervalDays: variant,
        easeFactor: 2.5,
        repetitions: variant,
        lapses: 0,
        deferredNextSession: false,
        lastReviewedAt: TIMESTAMP,
        updatedAt: TIMESTAMP,
      } as unknown as StoreRecordMap[K];
    case "reviewHistory":
      return {
        id,
        studySetId: `set-${label}`,
        itemId: `item-${label}`,
        reviewedAt: TIMESTAMP,
        result: variant === 1 ? "correct" : "incorrect",
        deviceId: LEGACY_DEVICE_ID,
        schedulingAlgorithm: LEGACY_SCHEDULING_ALGORITHM,
        schedulingVersion: LEGACY_SCHEDULING_VERSION,
        durationMs: variant * 100,
      } as StoreRecordMap[K];
    case "settings":
      return {
        id,
        value: { variant },
        updatedAt: TIMESTAMP,
      } as unknown as StoreRecordMap[K];
    case "syncState":
      return {
        id,
        deviceId: `device-${label}`,
        createdAt: TIMESTAMP,
        updatedAt: TIMESTAMP,
      } as StoreRecordMap[K];
    case "bookmarks":
      return {
        id,
        itemId: `item-${label}`,
        collectionId: `collection-${label}`,
        createdAt: TIMESTAMP,
      } as StoreRecordMap[K];
    case "notes":
      return {
        id,
        itemId: `item-${label}`,
        text: `Note ${label}`,
        createdAt: TIMESTAMP,
        updatedAt: TIMESTAMP,
      } as StoreRecordMap[K];
    case "courseProgress":
      return {
        id,
        courseId: `course-${label}`,
        completedLessons: [
          {
            lessonId: `lesson-${label}`,
            completedAt: TIMESTAMP,
          },
        ],
        updatedAt: TIMESTAMP,
      } as unknown as StoreRecordMap[K];
    case "installedPacks":
      return {
        id,
        name: `Pack ${label}`,
        version: `1.0.${variant}`,
        installedAt: TIMESTAMP,
        updatedAt: TIMESTAMP,
      } as StoreRecordMap[K];
    case "customCollections":
      return {
        id,
        name: `Custom collection ${label}`,
        languageId: "ja",
        createdAt: TIMESTAMP,
        updatedAt: TIMESTAMP,
      } as StoreRecordMap[K];
    case "customItems":
      return {
        id,
        collectionId: `collection-${label}`,
        languageId: "ja",
        type: "vocabulary",
        data: { term: label },
        createdAt: TIMESTAMP,
        updatedAt: TIMESTAMP,
      } as unknown as StoreRecordMap[K];
    case "mediaAssets":
      return {
        id,
        packId: `pack-${label}`,
        mimeType: "text/plain",
        blob: new Blob([`Asset ${label}`], { type: "text/plain" }),
        createdAt: TIMESTAMP,
        updatedAt: TIMESTAMP,
      } as StoreRecordMap[K];
  }
}
