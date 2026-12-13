import type { ReviewHistoryRecord, StoredRecord } from "../storage/types";

export class SyncMergeError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "SyncMergeError";
  }
}

export interface RecordConflict<T extends StoredRecord> {
  readonly id: string;
  readonly local: T;
  readonly remote: T;
}

function eventPayload(event: ReviewHistoryRecord): string {
  return JSON.stringify([
    event.studySetId,
    event.itemId,
    event.reviewedAt,
    event.result,
    event.deviceId,
    event.schedulingAlgorithm,
    event.schedulingVersion,
    event.durationMs ?? null,
  ]);
}

/**
 * Union of review events by globally unique event ID. Review history is
 * append-only, so no event is ever dropped by a merge; a reused ID with a
 * different payload is rejected instead of silently choosing a winner.
 */
export function mergeReviewEvents(
  local: readonly ReviewHistoryRecord[],
  remote: readonly ReviewHistoryRecord[],
): readonly ReviewHistoryRecord[] {
  const merged = new Map<string, ReviewHistoryRecord>();
  for (const event of [...local, ...remote]) {
    const existing = merged.get(event.id);
    if (existing === undefined) {
      merged.set(event.id, event);
      continue;
    }
    if (eventPayload(existing) !== eventPayload(event)) {
      throw new SyncMergeError(
        `Review event "${event.id}" arrived with a different payload.`,
      );
    }
  }

  return [...merged.values()].sort((left, right) => {
    const byTime = left.reviewedAt.localeCompare(right.reviewedAt);
    return byTime === 0 ? left.id.localeCompare(right.id) : byTime;
  });
}

function updatedAt(record: StoredRecord): string | undefined {
  const value = (record as { readonly updatedAt?: unknown }).updatedAt;
  return typeof value === "string" ? value : undefined;
}

function recordsDiffer<T extends StoredRecord>(local: T, remote: T): boolean {
  const localUpdatedAt = updatedAt(local);
  const remoteUpdatedAt = updatedAt(remote);
  if (localUpdatedAt !== remoteUpdatedAt) {
    return true;
  }
  if (
    local.sync?.revision !== undefined &&
    remote.sync?.revision !== undefined &&
    local.sync.revision !== remote.sync.revision
  ) {
    return true;
  }
  return JSON.stringify(local) !== JSON.stringify(remote);
}

/**
 * Detects the same mutable record changed on both sides. Resolution is left to
 * the caller so no valid local data is overwritten during the foundation phase.
 */
export function detectRecordConflicts<T extends StoredRecord>(
  local: readonly T[],
  remote: readonly T[],
): readonly RecordConflict<T>[] {
  const remoteById = new Map(remote.map((record) => [record.id, record]));
  const conflicts: RecordConflict<T>[] = [];
  for (const record of local) {
    const other = remoteById.get(record.id);
    if (other !== undefined && recordsDiffer(record, other)) {
      conflicts.push({ id: record.id, local: record, remote: other });
    }
  }
  return conflicts;
}
