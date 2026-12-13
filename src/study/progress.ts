/** Stable ID shared by live review writes and deterministic replay. */
export function progressRecordId(studySetId: string, itemId: string): string {
  if (studySetId.length === 0 || itemId.length === 0) {
    throw new TypeError("A progress record needs a study set and item ID.");
  }
  return `progress:${studySetId}:${itemId}`;
}
