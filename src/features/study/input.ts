import type { LanguageModule } from "../../languages/types";

export interface AnswerInput {
  readonly display: string;
  readonly complete: string;
}

/**
 * Converts typed input twice: a partial value for display so an unfinished
 * syllable stays typable, and a finalized value for answer checking.
 */
export function convertAnswerInput(
  value: string,
  language: LanguageModule,
): AnswerInput {
  const convert = language.convertInput;
  if (convert === undefined) {
    return { display: value, complete: value };
  }

  return {
    display: convert(value, { finalize: false }),
    complete: convert(value),
  };
}

export interface AnswerInputState {
  /** Converts the current field value, tracking the raw romaji behind it. */
  convert(value: string): AnswerInput;
}

/**
 * Keeps the unconverted source so a pending n can become ん once the learner
 * types another n, without losing the ability to finish んな/んに next.
 */
export function createAnswerInputState(
  language: LanguageModule,
): AnswerInputState {
  const convert = language.convertInput;
  if (convert === undefined) {
    return {
      convert(value) {
        return { display: value, complete: value };
      },
    };
  }

  let raw = "";
  let display = "";

  return {
    convert(value) {
      if (value !== display) {
        if (value.startsWith(display)) {
          raw += value.slice(display.length);
        } else if (display.startsWith(value)) {
          const removed = display.length - value.length;
          raw = raw.slice(0, Math.max(0, raw.length - removed));
        } else {
          raw = value;
        }
      }
      const next = convertAnswerInput(raw, language);
      display = next.display;
      return next;
    },
  };
}
