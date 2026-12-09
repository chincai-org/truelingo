import type { ContentItem } from "../content/types";
import { createExerciseSource } from "./exercises/source";
import type { ExerciseSource } from "./exercises/types";

export interface StudyPrompt {
  readonly prompt: string;
  readonly answers: readonly string[];
  readonly meaning: string;
  readonly answerType?: "kana";
}

/**
 * Maps a category-neutral exercise source to the legacy typed drill fields.
 */
export function createStudyPromptFromSource(
  source: ExerciseSource,
): StudyPrompt | undefined {
  const answers =
    source.readings.length > 0
      ? source.readings
      : source.translations.length > 0
        ? source.translations
        : source.meanings;
  if (answers.length === 0) {
    return undefined;
  }

  return {
    prompt: source.primary,
    answers,
    meaning: source.meanings.join("; ") || source.translations.join("; "),
    ...(source.answerType === "kana" ? { answerType: "kana" as const } : {}),
  };
}

/**
 * Maps a learning item to the typed reading/translation drill. It shares the
 * exercise source adapters so every supported category uses one content view.
 */
export function createStudyPrompt(item: ContentItem): StudyPrompt | undefined {
  const source = createExerciseSource(item);
  return source === undefined ? undefined : createStudyPromptFromSource(source);
}
