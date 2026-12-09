import type { LanguageModule } from "../../languages/types";
import type {
  ExerciseDefinition,
  ExerciseResponse,
  ExerciseResult,
} from "./types";

function expectedLabels(exercise: ExerciseDefinition): readonly string[] {
  const answer = exercise.answer;
  switch (answer.kind) {
    case "text":
      return answer.accepted;
    case "reveal":
      return answer.answers;
    case "order":
      return answer.tokens;
    case "matching":
      return answer.pairs.map((pair) => pair.right);
    case "choice":
      return (exercise.choices ?? [])
        .filter((choice) => answer.correctChoiceIds.includes(choice.id))
        .map((choice) => choice.label);
  }
}

function distinct<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

function evaluateText(
  exercise: ExerciseDefinition,
  response: Extract<ExerciseResponse, { kind: "text" }>,
  language: LanguageModule,
): ExerciseResult {
  const answer = exercise.answer;
  if (answer.kind !== "text") {
    throw new TypeError("Text response does not match the exercise answer.");
  }
  const checked = language.checkAnswer(
    response.value,
    answer.accepted,
    answer.answerType === undefined
      ? undefined
      : { answerType: answer.answerType },
  );
  return {
    correct: checked.correct,
    normalizedInput: checked.normalizedInput,
    expectedAnswers: answer.accepted,
  };
}

function evaluateChoice(
  exercise: ExerciseDefinition,
  response: Extract<ExerciseResponse, { kind: "choice" }>,
): ExerciseResult {
  const answer = exercise.answer;
  if (answer.kind !== "choice") {
    throw new TypeError("Choice response does not match the exercise answer.");
  }
  const actual = distinct(response.choiceIds).sort();
  const expected = distinct(answer.correctChoiceIds).sort();
  return {
    correct:
      actual.length === expected.length &&
      actual.every((id, index) => id === expected[index]),
    expectedAnswers: expectedLabels(exercise),
  };
}

function evaluateMatching(
  exercise: ExerciseDefinition,
  response: Extract<ExerciseResponse, { kind: "matching" }>,
): ExerciseResult {
  const answer = exercise.answer;
  if (answer.kind !== "matching") {
    throw new TypeError(
      "Matching response does not match the exercise answer.",
    );
  }
  const expected = new Map(
    answer.pairs.map((pair) => [pair.id, pair.right] as const),
  );
  const seen = new Set<string>();
  let correct = response.matches.length === expected.size;
  for (const match of response.matches) {
    if (seen.has(match.pairId)) {
      correct = false;
      continue;
    }
    seen.add(match.pairId);
    if (expected.get(match.pairId) !== match.right) {
      correct = false;
    }
  }
  return {
    correct: correct && seen.size === expected.size,
    expectedAnswers: expectedLabels(exercise),
  };
}

function evaluateOrder(
  exercise: ExerciseDefinition,
  response: Extract<ExerciseResponse, { kind: "order" }>,
): ExerciseResult {
  const answer = exercise.answer;
  if (answer.kind !== "order") {
    throw new TypeError("Order response does not match the exercise answer.");
  }
  const correct =
    response.tokens.length === answer.tokens.length &&
    response.tokens.every((token, index) => token === answer.tokens[index]);
  return { correct, expectedAnswers: answer.tokens };
}

function evaluateReveal(
  exercise: ExerciseDefinition,
  response: Extract<ExerciseResponse, { kind: "reveal" }>,
): ExerciseResult {
  if (exercise.answer.kind !== "reveal") {
    throw new TypeError("Reveal response does not match the exercise answer.");
  }
  return {
    correct: response.correct,
    expectedAnswers: exercise.answer.answers,
  };
}

/**
 * Evaluates a response without touching progress or scheduling. The caller
 * decides whether the result should update a study set.
 */
export function evaluateExercise(
  exercise: ExerciseDefinition,
  response: ExerciseResponse,
  language: LanguageModule,
): ExerciseResult {
  switch (response.kind) {
    case "text":
      return evaluateText(exercise, response, language);
    case "choice":
      return evaluateChoice(exercise, response);
    case "matching":
      return evaluateMatching(exercise, response);
    case "order":
      return evaluateOrder(exercise, response);
    case "reveal":
      return evaluateReveal(exercise, response);
  }
}
