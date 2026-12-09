import type { AnswerContext, AnswerResult, LanguageModule } from "../types";
import { russianSpeechText } from "./speech";
import {
  displayRussianReading,
  foldRussianForSearch,
  normalizeRussianInput,
} from "./text";

function findMatch(
  input: string,
  acceptedAnswers: readonly string[],
  _context: AnswerContext | undefined,
): string | undefined {
  const normalizedInput = normalizeRussianInput(input);
  if (normalizedInput.length === 0) {
    return undefined;
  }
  for (const answer of acceptedAnswers) {
    if (normalizeRussianInput(answer) === normalizedInput) {
      return answer;
    }
  }
  return undefined;
}

export const russianLanguage: LanguageModule = {
  id: "ru",
  name: "Russian",
  nativeName: "Русский",
  direction: "ltr",
  capabilities: {
    writingSystems: ["cyrillic"],
    // Russian needs no input conversion: users type Cyrillic directly.
    inputConversion: false,
    answerChecking: true,
  },

  normalizeInput: normalizeRussianInput,

  checkAnswer(
    input: string,
    acceptedAnswers: readonly string[],
    context?: AnswerContext,
  ): AnswerResult {
    const matchedAnswer = findMatch(input, acceptedAnswers, context);

    return {
      correct: matchedAnswer !== undefined,
      normalizedInput: normalizeRussianInput(input),
      ...(matchedAnswer === undefined ? {} : { matchedAnswer }),
    };
  },

  speechText: russianSpeechText,

  displayReading: displayRussianReading,

  foldForSearch: foldRussianForSearch,
};

export { russianSpeechText } from "./speech";
export {
  displayRussianReading,
  foldRussianForSearch,
  normalizeRussianInput,
  stripStress,
} from "./text";
