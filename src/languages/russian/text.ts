/**
 * Russian text handling for answer checking and display.
 *
 * eSpeak NG needs its Russian dictionary (`ru_dict.gz`) before the `ru` voice
 * can load, so `npm run build:synth` bundles it for offline pronunciation.
 * Stress marks matter far more: combining acute (U+0301) is not ignored by
 * eSpeak, it moves the stress and corrupts the word, so it is stripped before
 * speech but kept for display and answer checking.
 */

const COMBINING_ACUTE = /\u0301/gu;
const SPACE_RUN = /\s+/gu;

/**
 * Removes stress marks so a word can be spoken. `молоко́` and `молоко` must
 * reach the engine as the same string.
 */
export function stripStress(value: string): string {
  return value.replace(COMBINING_ACUTE, "");
}

/**
 * Canonical form for comparison: NFC, lower case, `ё` folded to `е`, no stress
 * marks, and single spaces. Only equivalences Russian usage treats as the same
 * word are applied — no suffix stripping, so different words stay different.
 */
export function normalizeRussianInput(value: string): string {
  return stripStress(value.normalize("NFC"))
    .toLowerCase()
    .replace(/ё/gu, "е")
    .replace(/\u00a0/gu, " ")
    .replace(SPACE_RUN, " ")
    .trim();
}

/** Display form: keeps `ё` and stress marks, only tidies spacing. */
export function displayRussianReading(value: string): string {
  return value.normalize("NFC").replace(SPACE_RUN, " ").trim();
}

/** Search form: as normalize, with punctuation folded away. */
export function foldRussianForSearch(value: string): string {
  return normalizeRussianInput(value)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(SPACE_RUN, " ")
    .trim();
}
