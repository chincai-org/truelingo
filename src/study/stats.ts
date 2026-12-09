export interface AccuracyStats {
  readonly correctCards: number;
  readonly seenCards: number;
}

/**
 * Accuracy is the share of seen cards that are currently marked correct. Cards
 * that have never been seen are not part of the denominator.
 */
export function formatAccuracy(stats: AccuracyStats): string {
  if (stats.seenCards === 0) {
    return "—";
  }
  return `${Math.round((stats.correctCards / stats.seenCards) * 100)}%`;
}
