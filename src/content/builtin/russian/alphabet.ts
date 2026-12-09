import type { ContentCollection, VocabularyLearningItem } from "../../types";
import { russianAlphabetMetadata } from "./meta";

/** Letters are vocabulary: the letter plus the Latin sound a learner types. */
const letters: readonly { upper: string; lower: string; sound: string }[] = [
  { upper: "А", lower: "а", sound: "a" },
  { upper: "Б", lower: "б", sound: "b" },
  { upper: "В", lower: "в", sound: "v" },
  { upper: "Г", lower: "г", sound: "g" },
  { upper: "Д", lower: "д", sound: "d" },
  { upper: "Е", lower: "е", sound: "ye" },
  { upper: "Ё", lower: "ё", sound: "yo" },
  { upper: "Ж", lower: "ж", sound: "zh" },
  { upper: "З", lower: "з", sound: "z" },
  { upper: "И", lower: "и", sound: "i" },
  { upper: "Й", lower: "й", sound: "y" },
  { upper: "К", lower: "к", sound: "k" },
  { upper: "Л", lower: "л", sound: "l" },
  { upper: "М", lower: "м", sound: "m" },
  { upper: "Н", lower: "н", sound: "n" },
  { upper: "О", lower: "о", sound: "o" },
  { upper: "П", lower: "п", sound: "p" },
  { upper: "Р", lower: "р", sound: "r" },
  { upper: "С", lower: "с", sound: "s" },
  { upper: "Т", lower: "т", sound: "t" },
  { upper: "У", lower: "у", sound: "u" },
  { upper: "Ф", lower: "ф", sound: "f" },
  { upper: "Х", lower: "х", sound: "kh" },
  { upper: "Ц", lower: "ц", sound: "ts" },
  { upper: "Ч", lower: "ч", sound: "ch" },
  { upper: "Ш", lower: "ш", sound: "sh" },
  { upper: "Щ", lower: "щ", sound: "shch" },
  { upper: "Ъ", lower: "ъ", sound: "hard sign" },
  { upper: "Ы", lower: "ы", sound: "y (hard i)" },
  { upper: "Ь", lower: "ь", sound: "soft sign" },
  { upper: "Э", lower: "э", sound: "e" },
  { upper: "Ю", lower: "ю", sound: "yu" },
  { upper: "Я", lower: "я", sound: "ya" },
];

const letterItems: readonly VocabularyLearningItem[] = letters.map(
  ({ upper, lower, sound }, index) => {
    return {
      id: `ru:alphabet:letter:${String(index + 1).padStart(4, "0")}`,
      languageId: "ru",
      type: "vocabulary",
      collectionId: russianAlphabetMetadata.id,
      tags: ["alphabet", "cyrillic", "foundation"],
      level: "beginner",
      data: {
        word: upper,
        meanings: [sound],
        partOfSpeech: ["letter"],
        examples: [{ word: lower, translation: `${upper} lowercase` }],
      },
    };
  },
);

export const russianAlphabetCollection: ContentCollection<VocabularyLearningItem> =
  {
    ...russianAlphabetMetadata,
    source: "builtin",
    items: letterItems,
  };
