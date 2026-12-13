import type {
  ProgressRecord,
  ReviewHistoryRecord,
  StudySetRecord,
} from "../storage/types";
import { progressRecordId } from "../study/progress";
import type { SchedulingProgress } from "../study/scheduling";
import { scheduleReview } from "../study/scheduling";

export interface ReplayProgressOptions {
  /** Active resets by study set ID, with the reset timestamp. */
  readonly resets: ReadonlyMap<string, string>;
  readonly events: readonly ReviewHistoryRecord[];
  readonly studySets: readonly StudySetRecord[];
  /** Latest session release per `studySetId\0itemId`. */
  readonly releases?: ReadonlyMap<string, string>;
  /**
   * `reset` replays only reset study sets. `all` also replays items whose
   * events carry a settings snapshot, which removes record-level
   * last-write-wins for new reviews.
   */
  readonly mode?: "reset" | "all";
}

function itemKey(studySetId: string, itemId: string): string {
  return `${studySetId}\u0000${itemId}`;
}

/**
 * Rebuilds SRS progress from append-only review events. Replaying in timestamp
 * order is deterministic on every device and does not depend on which device
 * wrote the surviving progress record last.
 *
 * Events at or before a reset are ignored because the reset deleted that
 * progress. A missing study set means the whole set was deleted, so replay is
 * skipped for it. Legacy events without a settings snapshot are only replayed
 * when the study set has an explicit reset; otherwise their record-level merge
 * is left untouched so old history cannot be reinterpreted with newer settings.
 */
export function replayProgress(
  options: ReplayProgressOptions,
): readonly ProgressRecord[] {
  const mode = options.mode ?? "reset";
  if (mode === "reset" && options.resets.size === 0) {
    return [];
  }

  const studySets = new Map(
    options.studySets.map((record) => [record.id, record]),
  );
  const eventsByItem = new Map<string, ReviewHistoryRecord[]>();
  for (const event of options.events) {
    const resetAt = options.resets.get(event.studySetId);
    if (resetAt !== undefined) {
      if (event.reviewedAt <= resetAt) {
        continue;
      }
    } else if (mode !== "all") {
      continue;
    }
    const key = itemKey(event.studySetId, event.itemId);
    const list = eventsByItem.get(key);
    if (list === undefined) {
      eventsByItem.set(key, [event]);
    } else {
      list.push(event);
    }
  }

  const records = new Map<string, ProgressRecord>();
  for (const events of eventsByItem.values()) {
    events.sort((left, right) => {
      const byTime = left.reviewedAt.localeCompare(right.reviewedAt);
      return byTime === 0 ? left.id.localeCompare(right.id) : byTime;
    });
    const first = events[0];
    if (first === undefined) {
      continue;
    }
    const studySet = studySets.get(first.studySetId);
    if (studySet === undefined) {
      continue;
    }
    if (
      !options.resets.has(first.studySetId) &&
      !events.every((event) => event.settings !== undefined)
    ) {
      continue;
    }

    let previous: SchedulingProgress | undefined;
    let lastEvent: ReviewHistoryRecord | undefined;
    for (const event of events) {
      const at = Date.parse(event.reviewedAt);
      if (!Number.isFinite(at)) {
        continue;
      }
      const scheduled = scheduleReview(
        previous,
        event.result === "correct",
        event.settings ?? studySet.settings,
        at,
      );
      records.set(progressRecordId(event.studySetId, event.itemId), {
        id: progressRecordId(event.studySetId, event.itemId),
        studySetId: event.studySetId,
        itemId: event.itemId,
        status: scheduled.status,
        dueAt: scheduled.dueAt,
        intervalDays: scheduled.intervalDays,
        easeFactor: scheduled.easeFactor,
        repetitions: scheduled.repetitions,
        lapses: scheduled.lapses,
        deferredNextSession: scheduled.deferredNextSession,
        lastReviewedAt: event.reviewedAt,
        updatedAt: event.reviewedAt,
      });
      previous = scheduled;
      lastEvent = event;
    }

    if (lastEvent === undefined) {
      continue;
    }
    const record = records.get(
      progressRecordId(lastEvent.studySetId, lastEvent.itemId),
    );
    if (record === undefined) {
      continue;
    }
    const releasedAt = options.releases?.get(
      itemKey(lastEvent.studySetId, lastEvent.itemId),
    );
    if (releasedAt !== undefined) {
      const newer =
        releasedAt > lastEvent.reviewedAt && record.deferredNextSession;
      const released = newer
        ? {
            dueAt: releasedAt,
            deferredNextSession: false,
            updatedAt: releasedAt,
          }
        : {};
      records.set(record.id, { ...record, ...released, releasedAt });
    }
  }

  return [...records.values()];
}

/** Reset-only replay kept as the narrow public helper. */
export function replayProgressAfterResets(
  options: ReplayProgressOptions,
): readonly ProgressRecord[] {
  return replayProgress({ ...options, mode: "reset" });
}
