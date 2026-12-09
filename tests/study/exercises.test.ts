import { describe, expect, it } from "vitest";
import type {
  ConjugationLearningItem,
  CounterLearningItem,
  CustomLearningItem,
  GrammarLearningItem,
  KanjiLearningItem,
  ReadingLearningItem,
  SentenceLearningItem,
  VocabularyLearningItem,
} from "../../src/content/types";
import { japaneseLanguage } from "../../src/languages/japanese";
import {
  createExerciseSource,
  evaluateExercise,
  generateExercise,
  selectExercise,
} from "../../src/study/exercises";
import { createStudyPrompt } from "../../src/study/prompt";

function vocabulary(
  id: string,
  word: string,
  reading: string,
  meaning: string,
): VocabularyLearningItem {
  return {
    id,
    languageId: "ja",
    type: "vocabulary",
    collectionId: "vocabulary",
    tags: [],
    data: { word, reading, readings: [reading], meanings: [meaning] },
  };
}

const station = vocabulary("v1", "駅", "えき", "station");
const meeting = vocabulary("v2", "会う", "あう", "to meet");
const politics = vocabulary("v3", "政治", "せいじ", "politics");

const grammar: GrammarLearningItem = {
  id: "g1",
  languageId: "ja",
  type: "grammar",
  collectionId: "grammar",
  tags: [],
  data: {
    pattern: "〜ている",
    meaning: "is doing",
    examples: [{ japanese: "食べている", translation: "is eating" }],
  },
};

const sentence: SentenceLearningItem = {
  id: "s1",
  languageId: "ja",
  type: "sentence",
  collectionId: "sentence",
  tags: [],
  data: {
    text: "私は学生です",
    reading: "わたしはがくせいです",
    translation: "I am a student.",
  },
};

const conjugation: ConjugationLearningItem = {
  id: "j1",
  languageId: "ja",
  type: "conjugation",
  collectionId: "conjugation",
  tags: [],
  data: {
    dictionaryForm: "書く",
    reading: "かく",
    meanings: ["to write"],
    wordClass: "godan",
    form: "te",
    formLabel: "Te-form",
    value: "書いて",
    valueReading: "かいて",
  },
};

const counter: CounterLearningItem = {
  id: "n1",
  languageId: "ja",
  type: "counter",
  collectionId: "counter",
  tags: [],
  data: {
    value: 3,
    counter: "本",
    reading: "さんぼん",
    numberReading: "さん",
    meanings: ["three long objects"],
  },
};

const reading: ReadingLearningItem = {
  id: "r1",
  languageId: "ja",
  type: "reading",
  collectionId: "reading",
  tags: [],
  data: {
    title: "田中さんの一日",
    text: "田中さんは毎朝七時に起きます。",
    reading: "たなかさんはまいあさしちじにおきます。",
    furigana: "田中[たなか]さんは毎朝[まいあさ]七時[しちじ]に起[お]きます。",
    translation: "Tanaka gets up at seven every morning.",
    question: {
      prompt: "田中さんは何時に起きますか。",
      choices: ["六時", "七時", "八時"],
      answerIndex: 1,
      explanation: "The passage says 七時.",
    },
  },
};

const custom: CustomLearningItem = {
  id: "c1",
  languageId: "ja",
  type: "custom",
  collectionId: "custom",
  tags: [],
  data: {
    prompt: "Question",
    answers: ["Answer"],
    meaning: "Meaning",
  },
};

const sources = [station, meeting, politics].map((item) => {
  const source = createExerciseSource(item);
  if (source === undefined) {
    throw new Error("Expected a vocabulary exercise source.");
  }
  return source;
});

describe("exercise sources", () => {
  it("maps every supported content category without inventing answers", () => {
    expect(createExerciseSource(station)).toMatchObject({
      itemId: "v1",
      category: "vocabulary",
      primary: "駅",
      readings: ["えき"],
      meanings: ["station"],
    });
    expect(createExerciseSource(grammar)).toMatchObject({
      primary: "〜ている",
      meanings: ["is doing"],
    });
    expect(createExerciseSource(sentence)).toMatchObject({
      primary: "私は学生です",
      translations: ["I am a student."],
    });
    expect(createExerciseSource(custom)).toMatchObject({
      primary: "Question",
      readings: ["Answer"],
      meanings: ["Meaning"],
    });
    expect(createExerciseSource(conjugation)).toMatchObject({
      primary: "書く（Te-form）",
      readings: ["書いて", "かいて"],
      meanings: ["to write"],
      writing: { prompt: "Te-form: 書く", expected: "書いて" },
    });
    expect(createExerciseSource(counter)).toMatchObject({
      primary: "3本",
      readings: ["さんぼん"],
      meanings: ["three long objects"],
    });
    expect(createExerciseSource(reading)).toMatchObject({
      primary: "田中さんの一日",
      translations: ["Tanaka gets up at seven every morning."],
      passage: {
        text: "田中さんは毎朝七時に起きます。",
        furigana:
          "田中[たなか]さんは毎朝[まいあさ]七時[しちじ]に起[お]きます。",
      },
      question: {
        prompt: "田中さんは何時に起きますか。",
        choices: ["六時", "七時", "八時"],
        answerIndex: 1,
      },
    });
  });

  it("creates a typed prompt for every supported category", () => {
    expect(createStudyPrompt(grammar)).toMatchObject({
      prompt: "〜ている",
      answers: ["is doing"],
    });
    expect(createStudyPrompt(sentence)).toMatchObject({
      prompt: "私は学生です",
      answers: ["わたしはがくせいです"],
    });
    expect(createStudyPrompt(custom)).toMatchObject({
      prompt: "Question",
      answers: ["Answer"],
    });
  });

  it("supports kanji items that only provide readings", () => {
    const kanji: KanjiLearningItem = {
      id: "k1",
      languageId: "ja",
      type: "kanji",
      collectionId: "kanji",
      tags: [],
      data: { character: "駅", onyomi: ["エキ"], kunyomi: [], meanings: [] },
    };

    expect(createExerciseSource(kanji)).toMatchObject({
      primary: "駅",
      readings: ["エキ"],
      meanings: [],
    });

    const source = createExerciseSource(kanji);
    if (source === undefined) {
      throw new Error("Expected a kanji exercise source.");
    }
    expect(generateExercise(source, "writing")).toMatchObject({
      type: "writing",
      prompt: "エキ",
      expected: "駅",
    });
  });

  it("rejects custom items without a prompt or answer", () => {
    const empty: CustomLearningItem = {
      id: "c2",
      languageId: "ja",
      type: "custom",
      collectionId: "custom",
      tags: [],
      data: { note: "nothing to practise" },
    };

    expect(createExerciseSource(empty)).toBeUndefined();
  });
});

describe("exercise generation", () => {
  it("generates and evaluates a typed reading exercise", () => {
    const source = sources[0];
    if (source === undefined) {
      throw new Error("Expected a vocabulary source.");
    }
    const exercise = generateExercise(source, "typed");

    expect(exercise).toMatchObject({
      type: "typed",
      prompt: "駅",
      answer: { kind: "text", accepted: ["えき"] },
    });
    if (exercise === undefined) {
      throw new Error("Expected a typed exercise.");
    }
    expect(
      evaluateExercise(
        exercise,
        { kind: "text", value: "eki" },
        japaneseLanguage,
      ).correct,
    ).toBe(true);
    expect(
      evaluateExercise(
        exercise,
        { kind: "text", value: "あう" },
        japaneseLanguage,
      ).correct,
    ).toBe(false);
  });

  it("generates multiple choice and recognition exercises from a pool", () => {
    const source = sources[0];
    if (source === undefined) {
      throw new Error("Expected a vocabulary source.");
    }
    const multipleChoice = generateExercise(source, "multiple-choice", {
      pool: sources,
      random: () => 0.5,
    });
    if (
      multipleChoice === undefined ||
      multipleChoice.answer.kind !== "choice"
    ) {
      throw new Error("Expected a multiple-choice exercise.");
    }
    const correctIds = multipleChoice.answer.correctChoiceIds;
    const correctChoice = multipleChoice.choices?.find((choice) =>
      correctIds.includes(choice.id),
    );
    expect(correctChoice?.label).toBe("えき");
    expect(multipleChoice.choices?.length).toBeGreaterThanOrEqual(2);
    expect(
      evaluateExercise(
        multipleChoice,
        { kind: "choice", choiceIds: correctIds },
        japaneseLanguage,
      ).correct,
    ).toBe(true);

    const recognition = generateExercise(source, "recognition", {
      pool: sources,
      random: () => 0.5,
    });
    if (recognition === undefined || recognition.answer.kind !== "choice") {
      throw new Error("Expected a recognition exercise.");
    }
    const recognizedIds = recognition.answer.correctChoiceIds;
    const recognized = recognition.choices?.find((choice) =>
      recognizedIds.includes(choice.id),
    );
    expect(recognized?.label).toBe("駅");
    expect(recognition.prompt).toBe("station");
  });

  it("generates matching, ordering, blank, cloze, and translation exercises", () => {
    const source = sources[0];
    if (source === undefined) {
      throw new Error("Expected a vocabulary source.");
    }

    const matching = generateExercise(source, "matching");
    if (matching?.answer.kind !== "matching") {
      throw new Error("Expected a matching exercise.");
    }
    expect(matching.answer.pairs.length).toBeGreaterThanOrEqual(2);
    expect(
      evaluateExercise(
        matching,
        {
          kind: "matching",
          matches: matching.answer.pairs.map((pair) => ({
            pairId: pair.id,
            right: pair.right,
          })),
        },
        japaneseLanguage,
      ).correct,
    ).toBe(true);

    const grammarSource = createExerciseSource(grammar);
    const sentenceSource = createExerciseSource(sentence);
    if (grammarSource === undefined || sentenceSource === undefined) {
      throw new Error("Expected grammar and sentence sources.");
    }

    const fillBlank = generateExercise(grammarSource, "fill-blank");
    expect(fillBlank).toMatchObject({ prompt: "食べ___" });
    if (fillBlank === undefined) {
      throw new Error("Expected a fill-blank exercise.");
    }
    expect(
      evaluateExercise(
        fillBlank,
        { kind: "text", value: "ている" },
        japaneseLanguage,
      ).correct,
    ).toBe(true);

    const clozePool = [grammarSource, sentenceSource];
    const cloze = generateExercise(grammarSource, "cloze", { pool: clozePool });
    expect(cloze?.answer.kind).toBe("choice");

    const ordering = generateExercise(sentenceSource, "sentence-ordering", {
      random: () => 0,
    });
    if (ordering?.answer.kind !== "order") {
      throw new Error("Expected a sentence-ordering exercise.");
    }
    expect(ordering.tokens).toHaveLength(ordering.answer.tokens.length);
    expect(
      evaluateExercise(
        ordering,
        { kind: "order", tokens: ordering.answer.tokens },
        japaneseLanguage,
      ).correct,
    ).toBe(true);

    const translation = generateExercise(source, "translation");
    if (translation === undefined) {
      throw new Error("Expected a translation exercise.");
    }
    expect(
      evaluateExercise(
        translation,
        { kind: "text", value: "station" },
        japaneseLanguage,
      ).correct,
    ).toBe(true);
  });

  it("uses audio only when media exists and generates writing targets", () => {
    const source = sources[0];
    if (source === undefined) {
      throw new Error("Expected a vocabulary source.");
    }
    expect(generateExercise(source, "listening")).toBeUndefined();

    const audioSource = {
      ...source,
      media: [
        {
          path: "media/eki.mp3",
          kind: "audio" as const,
          mimeType: "audio/mpeg",
        },
      ],
    };
    expect(generateExercise(audioSource, "listening")).toMatchObject({
      type: "listening",
      answer: { kind: "text", accepted: ["駅", "えき"] },
    });
    expect(generateExercise(audioSource, "dictation")).toMatchObject({
      type: "dictation",
    });
    const writing = generateExercise(source, "writing");
    expect(writing).toMatchObject({
      type: "writing",
      prompt: "station",
      expected: "駅",
      answer: { kind: "text", accepted: ["駅"] },
    });
    if (writing === undefined) {
      throw new Error("Expected a writing exercise.");
    }
    expect(
      evaluateExercise(writing, { kind: "text", value: "駅" }, japaneseLanguage)
        .correct,
    ).toBe(true);
  });

  it("falls back when a category has no writing target", () => {
    const grammarSource = createExerciseSource(grammar);
    if (grammarSource === undefined) {
      throw new Error("Expected a grammar source.");
    }
    expect(selectExercise(grammarSource, ["writing"])?.type).toBe("typed");
  });

  it("generates comprehension exercises from reading passages", () => {
    const source = createExerciseSource(reading);
    if (source === undefined) {
      throw new Error("Expected a reading source.");
    }
    const exercise = generateExercise(source, "comprehension");
    expect(exercise).toMatchObject({
      type: "comprehension",
      prompt: "田中さんは何時に起きますか。",
      passage: "田中さんは毎朝七時に起きます。",
      passageFurigana:
        "田中[たなか]さんは毎朝[まいあさ]七時[しちじ]に起[お]きます。",
      explanation: "The passage says 七時.",
    });
    if (exercise === undefined || exercise.answer.kind !== "choice") {
      throw new Error("Expected a comprehension exercise.");
    }
    expect(exercise.choices).toHaveLength(3);
    expect(
      evaluateExercise(
        exercise,
        { kind: "choice", choiceIds: exercise.answer.correctChoiceIds },
        japaneseLanguage,
      ).correct,
    ).toBe(true);
  });

  it("generates audio comprehension only when audio and a question exist", () => {
    const source = createExerciseSource(reading);
    if (source === undefined) {
      throw new Error("Expected a reading source.");
    }
    expect(generateExercise(source, "audio-comprehension")).toBeUndefined();

    const audioSource = {
      ...source,
      media: [
        {
          path: "media/reading.mp3",
          kind: "audio" as const,
          mimeType: "audio/mpeg",
        },
      ],
    };
    const exercise = generateExercise(audioSource, "audio-comprehension");
    expect(exercise).toMatchObject({
      type: "audio-comprehension",
      prompt: "田中さんは何時に起きますか。",
      media: [{ path: "media/reading.mp3" }],
      explanation: "The passage says 七時.",
    });
    expect(exercise?.passage).toBeUndefined();
    if (exercise === undefined || exercise.answer.kind !== "choice") {
      throw new Error("Expected an audio comprehension exercise.");
    }
    expect(
      evaluateExercise(
        exercise,
        { kind: "choice", choiceIds: exercise.answer.correctChoiceIds },
        japaneseLanguage,
      ).correct,
    ).toBe(true);
  });

  it("generates typed exercises for conjugation and counter items", () => {
    const conjugationSource = createExerciseSource(conjugation);
    const counterSource = createExerciseSource(counter);
    if (conjugationSource === undefined || counterSource === undefined) {
      throw new Error("Expected conjugation and counter sources.");
    }
    const conjugationExercise = generateExercise(conjugationSource, "typed");
    expect(conjugationExercise).toMatchObject({
      prompt: "書く（Te-form）",
      answer: { kind: "text", accepted: ["書いて", "かいて"] },
    });
    const counterExercise = generateExercise(counterSource, "typed");
    expect(counterExercise).toMatchObject({
      prompt: "3本",
      answer: { kind: "text", accepted: ["さんぼん"] },
    });
    if (conjugationExercise === undefined || counterExercise === undefined) {
      throw new Error("Expected typed exercises.");
    }
    expect(
      evaluateExercise(
        conjugationExercise,
        { kind: "text", value: "かいて" },
        japaneseLanguage,
      ).correct,
    ).toBe(true);
    expect(
      evaluateExercise(
        counterExercise,
        { kind: "text", value: "sanbon" },
        japaneseLanguage,
      ).correct,
    ).toBe(true);
  });

  it("falls back when the requested exercise type is unavailable", () => {
    const source = sources[0];
    if (source === undefined) {
      throw new Error("Expected a vocabulary source.");
    }
    const exercise = selectExercise(source, ["cloze", "multiple-choice"], {
      pool: [source],
    });

    expect(exercise?.type).toBe("typed");
  });
});
