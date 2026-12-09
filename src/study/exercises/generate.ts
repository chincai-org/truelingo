import type {
  ExerciseChoice,
  ExerciseDefinition,
  ExercisePair,
  ExerciseSource,
  ExerciseType,
  WritingExerciseDefinition,
} from "./types";

export interface ExerciseGenerationOptions {
  readonly pool?: readonly ExerciseSource[];
  readonly random?: () => number;
  readonly maxChoices?: number;
}

const DEFAULT_MAX_CHOICES = 4;
const FALLBACK_TYPES: readonly ExerciseType[] = [
  "typed",
  "flashcard",
  "recognition",
  "multiple-choice",
  "translation",
  "comprehension",
  "matching",
  "fill-blank",
  "cloze",
  "sentence-ordering",
  "listening",
  "dictation",
  "audio-comprehension",
];

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [
      result[swapIndex] as T,
      result[index] as T,
    ];
  }
  return result;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values.filter((value) => value.trim().length > 0))];
}

function targetAnswers(source: ExerciseSource): readonly string[] {
  if (source.readings.length > 0) {
    return source.readings;
  }
  if (source.translations.length > 0) {
    return source.translations;
  }
  return source.meanings;
}

function sameFieldValues(
  source: ExerciseSource,
  field: "readings" | "translations" | "meanings",
): readonly string[] {
  return source[field];
}

function choicesFrom(
  correct: string,
  wrong: readonly string[],
  random: () => number,
  maxChoices: number,
):
  | { readonly choices: ExerciseChoice[]; readonly correctId: string }
  | undefined {
  const distractors = shuffle(
    unique(wrong).filter((value) => value !== correct),
    random,
  ).slice(0, Math.max(0, maxChoices - 1));
  if (distractors.length === 0) {
    return undefined;
  }
  const labels = shuffle([correct, ...distractors], random);
  const choices = labels.map((label, index) => ({
    id: `choice-${index + 1}`,
    label,
  }));
  const correctChoice = choices.find((choice) => choice.label === correct);
  if (correctChoice === undefined) {
    return undefined;
  }
  return { choices, correctId: correctChoice.id };
}

function poolFieldValues(
  source: ExerciseSource,
  pool: readonly ExerciseSource[],
  field: "readings" | "translations" | "meanings",
): string[] {
  return unique(
    pool
      .filter((candidate) => candidate.itemId !== source.itemId)
      .flatMap((candidate) => sameFieldValues(candidate, field)),
  );
}

function base<T extends ExerciseType>(
  source: ExerciseSource,
  type: T,
  prompt: string,
  instructions: string,
): Pick<
  ExerciseDefinition,
  | "id"
  | "itemId"
  | "collectionId"
  | "prompt"
  | "instructions"
  | "promptFurigana"
> & { readonly type: T } {
  return {
    id: `${source.itemId}:${type}`,
    itemId: source.itemId,
    collectionId: source.collectionId,
    type,
    prompt,
    instructions,
    ...(source.furigana === undefined || prompt !== source.primary
      ? {}
      : { promptFurigana: source.furigana }),
  };
}

function typed(source: ExerciseSource): ExerciseDefinition | undefined {
  const accepted = targetAnswers(source);
  if (accepted.length === 0) {
    return undefined;
  }
  const reading = source.readings.length > 0;
  return {
    ...base(
      source,
      "typed",
      source.primary,
      reading ? "Type the reading." : "Type the answer.",
    ),
    answer: {
      kind: "text",
      accepted,
      ...(reading && source.answerType !== undefined
        ? { answerType: source.answerType }
        : reading
          ? {}
          : { answerType: "text" as const }),
    },
  };
}

function flashcard(source: ExerciseSource): ExerciseDefinition | undefined {
  const answers = unique([
    ...source.readings,
    ...source.translations,
    ...source.meanings,
  ]);
  if (answers.length === 0) {
    return undefined;
  }
  return {
    ...base(
      source,
      "flashcard",
      source.primary,
      "Recall the answer, then reveal it.",
    ),
    answer: { kind: "reveal", answers },
  };
}

function multipleChoice(
  source: ExerciseSource,
  options: ExerciseGenerationOptions,
): ExerciseDefinition | undefined {
  const target = targetAnswers(source)[0];
  if (target === undefined) {
    return undefined;
  }
  const field =
    source.readings.length > 0
      ? "readings"
      : source.translations.length > 0
        ? "translations"
        : "meanings";
  const pool = options.pool ?? [];
  const built = choicesFrom(
    target,
    poolFieldValues(source, pool, field),
    options.random ?? Math.random,
    options.maxChoices ?? DEFAULT_MAX_CHOICES,
  );
  if (built === undefined) {
    return undefined;
  }
  return {
    ...base(
      source,
      "multiple-choice",
      source.primary,
      "Choose the correct answer.",
    ),
    choices: built.choices,
    answer: { kind: "choice", correctChoiceIds: [built.correctId] },
  };
}

function recognition(
  source: ExerciseSource,
  options: ExerciseGenerationOptions,
): ExerciseDefinition | undefined {
  const prompt =
    source.meanings[0] ?? source.translations[0] ?? source.readings[0];
  if (prompt === undefined) {
    return undefined;
  }
  const pool = options.pool ?? [];
  const wrong = unique(
    pool
      .filter((candidate) => candidate.itemId !== source.itemId)
      .map((candidate) => candidate.primary),
  );
  const built = choicesFrom(
    source.primary,
    wrong,
    options.random ?? Math.random,
    options.maxChoices ?? DEFAULT_MAX_CHOICES,
  );
  if (built === undefined) {
    return undefined;
  }
  return {
    ...base(source, "recognition", prompt, "Choose the matching answer."),
    choices: built.choices,
    answer: { kind: "choice", correctChoiceIds: [built.correctId] },
  };
}

function matching(
  source: ExerciseSource,
  options: ExerciseGenerationOptions,
): ExerciseDefinition | undefined {
  const seeds = source.pairs ?? [];
  if (seeds.length < 2) {
    return undefined;
  }
  const pairs: ExercisePair[] = seeds.map((pair, index) => ({
    id: `pair-${index + 1}`,
    left: pair.left,
    right: pair.right,
  }));
  const rightOptions = shuffle(
    unique(pairs.map((pair) => pair.right)),
    options.random ?? Math.random,
  );
  return {
    ...base(
      source,
      "matching",
      "Match each label to its answer.",
      "Choose a matching answer for every label.",
    ),
    pairs,
    rightOptions,
    answer: { kind: "matching", pairs },
  };
}

function fillBlank(source: ExerciseSource): ExerciseDefinition | undefined {
  const blank = source.blank;
  if (blank === undefined) {
    return undefined;
  }
  return {
    ...base(source, "fill-blank", blank.text, "Complete the missing part."),
    answer: { kind: "text", accepted: [blank.answer], answerType: "text" },
  };
}

function cloze(
  source: ExerciseSource,
  options: ExerciseGenerationOptions,
): ExerciseDefinition | undefined {
  const blank = source.blank;
  if (blank === undefined) {
    return undefined;
  }
  const wrong = unique(
    (options.pool ?? [])
      .filter((candidate) => candidate.itemId !== source.itemId)
      .map((candidate) => candidate.blank?.answer)
      .filter((answer): answer is string => answer !== undefined),
  );
  const built = choicesFrom(
    blank.answer,
    wrong,
    options.random ?? Math.random,
    options.maxChoices ?? DEFAULT_MAX_CHOICES,
  );
  if (built === undefined) {
    return undefined;
  }
  return {
    ...base(source, "cloze", blank.text, "Choose the missing part."),
    choices: built.choices,
    answer: { kind: "choice", correctChoiceIds: [built.correctId] },
  };
}

function translation(source: ExerciseSource): ExerciseDefinition | undefined {
  const accepted =
    source.translations.length > 0 ? source.translations : source.meanings;
  if (accepted.length === 0) {
    return undefined;
  }
  return {
    ...base(source, "translation", source.primary, "Translate the prompt."),
    answer: { kind: "text", accepted, answerType: "text" },
  };
}

function comprehension(source: ExerciseSource): ExerciseDefinition | undefined {
  const question = source.question;
  const passage = source.passage;
  if (question === undefined || passage === undefined) {
    return undefined;
  }
  const choices = question.choices.map((label, index) => ({
    id: `choice-${index + 1}`,
    label,
  }));
  const correct = choices[question.answerIndex];
  if (correct === undefined) {
    return undefined;
  }
  return {
    ...base(
      source,
      "comprehension",
      question.prompt,
      "Read the passage, then choose the best answer.",
    ),
    passage: passage.text,
    ...(passage.furigana === undefined
      ? {}
      : { passageFurigana: passage.furigana }),
    ...(question.explanation === undefined
      ? {}
      : { explanation: question.explanation }),
    choices,
    answer: { kind: "choice", correctChoiceIds: [correct.id] },
  };
}

function writing(
  source: ExerciseSource,
): WritingExerciseDefinition | undefined {
  const target = source.writing;
  if (target === undefined) {
    return undefined;
  }
  return {
    ...base(source, "writing", target.prompt, "Write the answer."),
    expected: target.expected,
    answer: {
      kind: "text",
      accepted: [target.expected],
      answerType: "text",
    },
  };
}

function sentenceOrdering(
  source: ExerciseSource,
  options: ExerciseGenerationOptions,
): ExerciseDefinition | undefined {
  const tokens = source.tokens;
  if (tokens === undefined || tokens.length < 2) {
    return undefined;
  }
  let shuffled = shuffle(tokens, options.random ?? Math.random);
  if (shuffled.join("\u0000") === tokens.join("\u0000")) {
    shuffled = [...tokens.slice(1), tokens[0] as string];
  }
  return {
    ...base(
      source,
      "sentence-ordering",
      "Arrange the parts in the correct order.",
      "Add each part in order, then submit.",
    ),
    tokens: shuffled,
    answer: { kind: "order", tokens },
  };
}

function audioExercise(
  source: ExerciseSource,
  type: "listening" | "dictation",
): ExerciseDefinition | undefined {
  const media = source.media.filter((reference) => reference.kind === "audio");
  if (media.length === 0) {
    return undefined;
  }
  const accepted = unique([source.primary, ...source.readings]);
  return {
    ...base(
      source,
      type,
      type === "listening"
        ? "Listen and type what you hear."
        : "Listen and transcribe the audio.",
      type === "listening"
        ? "Play the audio, then type the answer."
        : "Play the audio, then write what you hear.",
    ),
    media,
    answer: { kind: "text", accepted, answerType: "text" },
  };
}

/**
 * Comprehension answered from audio instead of a written passage. The audio
 * reference and the question both come from content; nothing is synthesized
 * into a fake passage.
 */
function audioComprehension(
  source: ExerciseSource,
): ExerciseDefinition | undefined {
  const media = source.media.filter((reference) => reference.kind === "audio");
  const question = source.question;
  if (media.length === 0 || question === undefined) {
    return undefined;
  }
  const choices = question.choices.map((label, index) => ({
    id: `choice-${index + 1}`,
    label,
  }));
  const correct = choices[question.answerIndex];
  if (correct === undefined) {
    return undefined;
  }
  return {
    ...base(
      source,
      "audio-comprehension",
      question.prompt,
      "Listen to the audio, then choose the best answer.",
    ),
    media,
    ...(question.explanation === undefined
      ? {}
      : { explanation: question.explanation }),
    choices,
    answer: { kind: "choice", correctChoiceIds: [correct.id] },
  };
}

/**
 * Creates one exercise definition from a category-neutral source. Returning
 * undefined means the source cannot support that exercise type.
 */
export function generateExercise(
  source: ExerciseSource,
  type: ExerciseType,
  options: ExerciseGenerationOptions = {},
): ExerciseDefinition | undefined {
  switch (type) {
    case "flashcard":
      return flashcard(source);
    case "typed":
      return typed(source);
    case "multiple-choice":
      return multipleChoice(source, options);
    case "matching":
      return matching(source, options);
    case "fill-blank":
      return fillBlank(source);
    case "cloze":
      return cloze(source, options);
    case "translation":
      return translation(source);
    case "comprehension":
      return comprehension(source);
    case "sentence-ordering":
      return sentenceOrdering(source, options);
    case "listening":
      return audioExercise(source, "listening");
    case "dictation":
      return audioExercise(source, "dictation");
    case "audio-comprehension":
      return audioComprehension(source);
    case "recognition":
      return recognition(source, options);
    case "writing":
      return writing(source);
  }
}

/**
 * Picks the first available exercise, preserving the requested order and
 * falling back to a safe typed/flashcard exercise.
 */
export function selectExercise(
  source: ExerciseSource,
  preferred: readonly ExerciseType[],
  options: ExerciseGenerationOptions = {},
): ExerciseDefinition | undefined {
  const types = [...new Set([...preferred, ...FALLBACK_TYPES])];
  for (const type of types) {
    const exercise = generateExercise(source, type, options);
    if (exercise !== undefined) {
      return exercise;
    }
  }
  return undefined;
}
