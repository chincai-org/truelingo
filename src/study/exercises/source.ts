import type {
  ConjugationLearningItem,
  ContentItem,
  CounterLearningItem,
  GrammarLearningItem,
  KanaLearningItem,
  KanjiLearningItem,
  ReadingLearningItem,
  SentenceLearningItem,
  VocabularyLearningItem,
} from "../../content/types";
import type {
  ExerciseBlank,
  ExerciseExample,
  ExercisePairSeed,
  ExerciseSource,
} from "./types";

function strings(values: readonly (string | undefined)[]): string[] {
  return [
    ...new Set(
      values.filter(
        (value): value is string =>
          value !== undefined && value.trim().length > 0,
      ),
    ),
  ];
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  return value as Record<string, unknown>;
}

function valueStrings(value: unknown): string[] {
  if (typeof value === "string") {
    return strings([value]);
  }
  if (!Array.isArray(value)) {
    return [];
  }
  return strings(
    value.filter((entry): entry is string => typeof entry === "string"),
  );
}

function addBlank(
  text: string | undefined,
  target: string | undefined,
): ExerciseBlank | undefined {
  if (text === undefined || target === undefined) {
    return undefined;
  }
  const trimmed = target.replace(/^[〜~]/u, "");
  if (trimmed.length === 0) {
    return undefined;
  }
  const index = text.lastIndexOf(trimmed);
  if (index < 0) {
    return undefined;
  }
  return {
    text: `${text.slice(0, index)}___${text.slice(index + trimmed.length)}`,
    answer: trimmed,
  };
}

function splitTokens(text: string): string[] {
  const spaced = text.trim().split(/\s+/u).filter(Boolean);
  if (spaced.length > 1) {
    return spaced;
  }
  return [...text.replace(/\s+/gu, "")];
}

function sentenceBlank(
  sentence: SentenceLearningItem,
): ExerciseBlank | undefined {
  const tokens = splitTokens(sentence.data.text);
  const answer = [...tokens]
    .reverse()
    .find((token) => /[\p{L}\p{N}]/u.test(token));
  return addBlank(sentence.data.text, answer);
}

function examplesOf(
  values: readonly {
    readonly japanese?: string;
    readonly word?: string;
    readonly text?: string;
    readonly reading?: string;
    readonly translation?: string;
  }[],
): ExerciseExample[] {
  const examples: ExerciseExample[] = [];
  for (const value of values) {
    const text = value.text ?? value.japanese ?? value.word;
    if (text === undefined || text.trim().length === 0) {
      continue;
    }
    examples.push({
      text,
      ...(value.reading === undefined ? {} : { reading: value.reading }),
      ...(value.translation === undefined
        ? {}
        : { translation: value.translation }),
    });
  }
  return examples;
}

function pairSeeds(
  values: readonly {
    readonly left?: string;
    readonly right?: string;
  }[],
): ExercisePairSeed[] {
  const pairs: ExercisePairSeed[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    if (value.left === undefined || value.right === undefined) {
      continue;
    }
    if (value.left.trim().length === 0 || value.right.trim().length === 0) {
      continue;
    }
    const key = `${value.left}\u0000${value.right}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    pairs.push({ left: value.left, right: value.right });
  }
  return pairs;
}

function fieldPairs(
  fields: readonly { readonly label: string; readonly value: string }[],
): ExercisePairSeed[] {
  const pairs: ExercisePairSeed[] = [];
  const seenLeft = new Set<string>();
  const seenRight = new Set<string>();
  for (const field of fields) {
    if (field.value.trim().length === 0) {
      continue;
    }
    if (seenLeft.has(field.label) || seenRight.has(field.value)) {
      continue;
    }
    seenLeft.add(field.label);
    seenRight.add(field.value);
    pairs.push({ left: field.label, right: field.value });
  }
  return pairs;
}

function fromKana(item: KanaLearningItem): ExerciseSource | undefined {
  const readings = strings(item.data.romaji);
  if (readings.length === 0) {
    return undefined;
  }
  return {
    itemId: item.id,
    collectionId: item.collectionId,
    category: item.type,
    languageId: item.languageId,
    primary: item.data.character,
    readings,
    meanings: [],
    translations: [],
    examples: [],
    media: item.media ?? [],
    answerType: "kana",
    pairs: fieldPairs([
      { label: "Character", value: item.data.character },
      { label: "Romaji", value: readings.join(", ") },
    ]),
    writing: {
      prompt: `Write the ${item.data.script} character for “${readings.join(" / ")}”.`,
      expected: item.data.character,
    },
  };
}

function fromVocabulary(
  item: VocabularyLearningItem,
): ExerciseSource | undefined {
  const readings = strings([...(item.data.readings ?? []), item.data.reading]);
  if (readings.length === 0 && item.data.meanings.length === 0) {
    return undefined;
  }
  const meanings = strings(item.data.meanings);
  return {
    itemId: item.id,
    collectionId: item.collectionId,
    category: item.type,
    languageId: item.languageId,
    primary: item.data.word,
    readings,
    meanings,
    translations: meanings,
    examples: examplesOf(item.data.examples ?? []),
    media: item.media ?? [],
    pairs: fieldPairs([
      { label: "Word", value: item.data.word },
      { label: "Reading", value: readings.join(", ") },
      { label: "Meaning", value: meanings.join("; ") },
    ]),
    writing: {
      prompt: meanings.join("; "),
      expected: item.data.word,
    },
  };
}

function fromKanji(item: KanjiLearningItem): ExerciseSource | undefined {
  const readings = strings([...item.data.onyomi, ...item.data.kunyomi]);
  const meanings = strings(item.data.meanings);
  if (readings.length === 0 && meanings.length === 0) {
    return undefined;
  }
  return {
    itemId: item.id,
    collectionId: item.collectionId,
    category: item.type,
    languageId: item.languageId,
    primary: item.data.character,
    readings,
    meanings,
    translations: meanings,
    examples: examplesOf(item.data.examples ?? []),
    media: item.media ?? [],
    pairs: fieldPairs([
      { label: "Character", value: item.data.character },
      { label: "Reading", value: readings.join(", ") },
      { label: "Meaning", value: meanings.join("; ") },
    ]),
    writing: {
      prompt: meanings.length > 0 ? meanings.join("; ") : readings.join(" / "),
      expected: item.data.character,
    },
  };
}

function fromGrammar(item: GrammarLearningItem): ExerciseSource | undefined {
  const meanings = strings([item.data.meaning]);
  if (meanings.length === 0) {
    return undefined;
  }
  const examples = examplesOf(item.data.examples ?? []);
  const firstExample = examples[0];
  const exampleBlank =
    firstExample === undefined
      ? undefined
      : addBlank(firstExample.text, item.data.pattern);
  const blank =
    item.data.cloze === undefined
      ? exampleBlank
      : { text: item.data.cloze.text, answer: item.data.cloze.answer };
  return {
    itemId: item.id,
    collectionId: item.collectionId,
    category: item.type,
    languageId: item.languageId,
    primary: item.data.pattern,
    readings: [],
    meanings,
    translations: meanings,
    examples,
    media: item.media ?? [],
    answerType: "text",
    ...(blank === undefined ? {} : { blank }),
    pairs: fieldPairs([
      { label: "Pattern", value: item.data.pattern },
      { label: "Meaning", value: meanings.join("; ") },
      ...(item.data.comparison === undefined
        ? []
        : [{ label: "Compare", value: item.data.comparison }]),
    ]),
  };
}

function fromSentence(item: SentenceLearningItem): ExerciseSource | undefined {
  const translations = strings([item.data.translation]);
  if (translations.length === 0) {
    return undefined;
  }
  const tokens =
    item.data.tokens === undefined
      ? splitTokens(item.data.text)
      : [...item.data.tokens];
  const blank =
    item.data.blank === undefined
      ? sentenceBlank(item)
      : { text: item.data.blank.text, answer: item.data.blank.answer };
  return {
    itemId: item.id,
    collectionId: item.collectionId,
    category: item.type,
    languageId: item.languageId,
    primary: item.data.text,
    readings: strings([item.data.reading]),
    meanings: translations,
    translations,
    examples: examplesOf([
      {
        japanese: item.data.text,
        ...(item.data.reading === undefined
          ? {}
          : { reading: item.data.reading }),
        translation: item.data.translation,
      },
    ]),
    media: item.media ?? [],
    ...(item.data.furigana === undefined
      ? {}
      : { furigana: item.data.furigana }),
    ...(tokens.length > 1 ? { tokens } : {}),
    ...(blank === undefined ? {} : { blank }),
    pairs: fieldPairs([
      { label: "Sentence", value: item.data.text },
      { label: "Translation", value: translations.join("; ") },
    ]),
    writing: {
      prompt: item.data.translation,
      expected: item.data.text,
    },
  };
}

function fromConjugation(
  item: ConjugationLearningItem,
): ExerciseSource | undefined {
  const readings = strings([item.data.value, item.data.valueReading]);
  const meanings = strings(item.data.meanings);
  if (readings.length === 0 && meanings.length === 0) {
    return undefined;
  }
  return {
    itemId: item.id,
    collectionId: item.collectionId,
    category: item.type,
    languageId: item.languageId,
    primary: `${item.data.dictionaryForm}（${item.data.formLabel}）`,
    readings,
    meanings,
    translations: meanings,
    examples: examplesOf(item.data.examples ?? []),
    media: item.media ?? [],
    answerType: "text",
    pairs: fieldPairs([
      { label: item.data.formLabel, value: item.data.value },
      { label: "Dictionary form", value: item.data.dictionaryForm },
      { label: "Meaning", value: meanings.join("; ") },
    ]),
    writing: {
      prompt: `${item.data.formLabel}: ${item.data.dictionaryForm}`,
      expected: item.data.value,
    },
  };
}

function fromCounter(item: CounterLearningItem): ExerciseSource | undefined {
  const readings = strings([item.data.reading]);
  const meanings = strings(item.data.meanings);
  if (readings.length === 0 && meanings.length === 0) {
    return undefined;
  }
  const counter = item.data.counter ?? "";
  const primary = `${item.data.value}${counter}`;
  return {
    itemId: item.id,
    collectionId: item.collectionId,
    category: item.type,
    languageId: item.languageId,
    primary,
    readings,
    meanings,
    translations: meanings,
    examples: [],
    media: item.media ?? [],
    pairs: fieldPairs([
      { label: "Value", value: primary },
      { label: "Reading", value: item.data.reading },
      {
        label: "Usage",
        value: item.data.usage ?? meanings.join("; "),
      },
    ]),
  };
}

function fromReading(item: ReadingLearningItem): ExerciseSource | undefined {
  const translations = strings([item.data.translation]);
  const question = item.data.question;
  return {
    itemId: item.id,
    collectionId: item.collectionId,
    category: item.type,
    languageId: item.languageId,
    primary: item.data.title,
    readings: [],
    meanings: translations,
    translations,
    examples: examplesOf([
      {
        japanese: item.data.text,
        ...(item.data.reading === undefined
          ? {}
          : { reading: item.data.reading }),
        translation: item.data.translation,
      },
    ]),
    media: item.media ?? [],
    passage: {
      text: item.data.text,
      ...(item.data.furigana === undefined
        ? {}
        : { furigana: item.data.furigana }),
    },
    question,
    pairs: fieldPairs([
      { label: "Question", value: question.prompt },
      {
        label: "Answer",
        value: question.choices[question.answerIndex] ?? "",
      },
    ]),
  };
}

function fromCustom(
  item: ContentItem & { readonly type: "custom" },
): ExerciseSource | undefined {
  const data = recordOf(item.data);
  if (data === undefined) {
    return undefined;
  }

  const primary = valueStrings([
    data.prompt,
    data.question,
    data.front,
    data.term,
    data.word,
    data.character,
    data.text,
  ])[0];
  const readings = strings([
    ...valueStrings(data.readings),
    ...valueStrings(data.reading),
    ...valueStrings(data.answers),
    ...valueStrings(data.answer),
  ]);
  const meanings = strings([
    ...valueStrings(data.meanings),
    ...valueStrings(data.meaning),
  ]);
  const translations = strings([
    ...valueStrings(data.translations),
    ...valueStrings(data.translation),
    ...meanings,
  ]);

  if (
    primary === undefined ||
    (readings.length === 0 &&
      meanings.length === 0 &&
      translations.length === 0)
  ) {
    return undefined;
  }

  const examplesValue = Array.isArray(data.examples) ? data.examples : [];
  const examples: ExerciseExample[] = [];
  for (const value of examplesValue) {
    const example = recordOf(value);
    if (example === undefined) {
      continue;
    }
    const text = valueStrings([
      example.text,
      example.japanese,
      example.sentence,
    ])[0];
    if (text === undefined) {
      continue;
    }
    const translation = valueStrings([example.translation, example.meaning])[0];
    const reading = valueStrings([example.reading])[0];
    examples.push({
      text,
      ...(reading === undefined ? {} : { reading }),
      ...(translation === undefined ? {} : { translation }),
    });
  }

  const pairValues = Array.isArray(data.pairs) ? data.pairs : [];
  const pairs = pairSeeds(
    pairValues
      .map((value) => recordOf(value))
      .filter((value): value is Record<string, unknown> => value !== undefined)
      .map((value) => ({
        left: typeof value.left === "string" ? value.left : undefined,
        right: typeof value.right === "string" ? value.right : undefined,
      })),
  );
  const tokens = valueStrings(data.tokens);
  const blankRecord = recordOf(data.blank);
  const blank =
    blankRecord === undefined
      ? undefined
      : (() => {
          const text = valueStrings([blankRecord.text])[0];
          const answer = valueStrings([blankRecord.answer])[0];
          return text === undefined || answer === undefined
            ? undefined
            : { text, answer };
        })();

  return {
    itemId: item.id,
    collectionId: item.collectionId,
    category: item.type,
    languageId: item.languageId,
    primary,
    readings,
    meanings,
    translations,
    examples,
    media: item.media ?? [],
    ...(data.answerType === "kana" ? { answerType: "kana" as const } : {}),
    ...(pairs.length > 0
      ? { pairs }
      : {
          pairs: fieldPairs([
            { label: "Prompt", value: primary },
            {
              label: "Answer",
              value: (readings.length > 0 ? readings : translations).join(", "),
            },
            { label: "Meaning", value: meanings.join("; ") },
          ]),
        }),
    ...(tokens.length > 1 ? { tokens } : {}),
    ...(blank === undefined ? {} : { blank }),
  };
}

/**
 * Converts a learning item into the category-neutral fields exercise
 * generators understand. Unsupported data returns undefined rather than
 * guessing an answer.
 */
export function createExerciseSource(
  item: ContentItem,
): ExerciseSource | undefined {
  switch (item.type) {
    case "kana":
      return fromKana(item);
    case "vocabulary":
      return fromVocabulary(item);
    case "kanji":
      return fromKanji(item);
    case "grammar":
      return fromGrammar(item);
    case "conjugation":
      return fromConjugation(item);
    case "counter":
      return fromCounter(item);
    case "sentence":
      return fromSentence(item);
    case "reading":
      return fromReading(item);
    case "custom":
      return fromCustom(item);
  }
}
