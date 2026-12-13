import type { ContentItem } from "../content/types";
import { generateExercise, selectExercise } from "../study/exercises/generate";
import { createExerciseSource } from "../study/exercises/source";
import type { ExerciseType } from "../study/exercises/types";
import { createStudyPromptFromSource } from "../study/prompt";
import type { StudyCard } from "../study/types";

/**
 * Builds lesson cards with the shared exercise engine. This function never
 * writes SRS progress; lesson completion is stored separately.
 */
export function createLessonCards(
  items: readonly ContentItem[],
  exerciseType: ExerciseType | undefined,
): readonly StudyCard[] {
  const sources = items.flatMap((item) => {
    const source = createExerciseSource(item);
    return source === undefined ? [] : [source];
  });
  const cards: StudyCard[] = [];

  for (const source of sources) {
    const exercise =
      (exerciseType === undefined
        ? undefined
        : generateExercise(source, exerciseType, { pool: sources })) ??
      selectExercise(source, [], { pool: sources });
    const prompt = createStudyPromptFromSource(source);
    if (exercise === undefined || prompt === undefined) {
      continue;
    }
    cards.push({
      itemId: source.itemId,
      collectionId: source.collectionId,
      languageId: source.languageId,
      prompt: prompt.prompt,
      answers: prompt.answers,
      meaning: prompt.meaning,
      exercise,
      ...(prompt.answerType === undefined
        ? {}
        : { answerType: prompt.answerType }),
      seen: false,
    });
  }

  return cards;
}
