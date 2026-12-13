/**
 * Object keys are chosen by the engine and never reused. Adapters must accept
 * only this shape so an untrusted provider listing cannot inject a path.
 */
export const SYNC_OBJECT_KEY_PATTERN = /^(?:segment|snapshot)_[A-Za-z0-9._-]+$/;

export function isSyncObjectKey(value: string): boolean {
  return SYNC_OBJECT_KEY_PATTERN.test(value);
}
