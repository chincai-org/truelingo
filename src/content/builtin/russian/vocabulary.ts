import type { ContentCollection, VocabularyLearningItem } from "../../types";
import { russianVocabularyMetadata } from "./meta";

interface Word {
  readonly word: string;
  readonly meaning: string;
  readonly partOfSpeech?: string;
}

/**
 * 150 high-frequency Russian words with stress marks on the vowel a learner
 * would otherwise guess wrong. Stress is display-only: the language module
 * strips U+0301 before speech because eSpeak NG moves the stress instead of
 * ignoring the mark.
 *
 * Deliberately no `reading` field: Russian is phonetic, and the exercise engine
 * targets `readings` before `meanings`, so a reading here would ask learners to
 * retype the word they are looking at.
 */
const words: readonly Word[] = [
  // People and family
  { word: "челове́к", meaning: "person", partOfSpeech: "noun" },
  { word: "мужчи́на", meaning: "man", partOfSpeech: "noun" },
  { word: "же́нщина", meaning: "woman", partOfSpeech: "noun" },
  { word: "ребёнок", meaning: "child", partOfSpeech: "noun" },
  { word: "ма́ма", meaning: "mother", partOfSpeech: "noun" },
  { word: "па́па", meaning: "father", partOfSpeech: "noun" },
  { word: "брат", meaning: "brother", partOfSpeech: "noun" },
  { word: "сестра́", meaning: "sister", partOfSpeech: "noun" },
  { word: "сын", meaning: "son", partOfSpeech: "noun" },
  { word: "дочь", meaning: "daughter", partOfSpeech: "noun" },
  { word: "друг", meaning: "friend", partOfSpeech: "noun" },
  { word: "семья́", meaning: "family", partOfSpeech: "noun" },
  { word: "учи́тель", meaning: "teacher", partOfSpeech: "noun" },
  { word: "студе́нт", meaning: "student", partOfSpeech: "noun" },
  { word: "врач", meaning: "doctor", partOfSpeech: "noun" },

  // Everyday objects
  { word: "дом", meaning: "house", partOfSpeech: "noun" },
  { word: "кварти́ра", meaning: "apartment", partOfSpeech: "noun" },
  { word: "ко́мната", meaning: "room", partOfSpeech: "noun" },
  { word: "дверь", meaning: "door", partOfSpeech: "noun" },
  { word: "окно́", meaning: "window", partOfSpeech: "noun" },
  { word: "стол", meaning: "table", partOfSpeech: "noun" },
  { word: "стул", meaning: "chair", partOfSpeech: "noun" },
  { word: "крова́ть", meaning: "bed", partOfSpeech: "noun" },
  { word: "кни́га", meaning: "book", partOfSpeech: "noun" },
  { word: "телефо́н", meaning: "telephone", partOfSpeech: "noun" },
  { word: "компью́тер", meaning: "computer", partOfSpeech: "noun" },
  { word: "часы́", meaning: "clock, watch", partOfSpeech: "noun" },
  { word: "ключ", meaning: "key", partOfSpeech: "noun" },
  { word: "су́мка", meaning: "bag", partOfSpeech: "noun" },
  { word: "о́дежда", meaning: "clothing", partOfSpeech: "noun" },
  { word: "руба́шка", meaning: "shirt", partOfSpeech: "noun" },
  { word: "пла́тье", meaning: "dress", partOfSpeech: "noun" },
  { word: "о́бувь", meaning: "footwear", partOfSpeech: "noun" },

  // Food and drink
  { word: "хлеб", meaning: "bread", partOfSpeech: "noun" },
  { word: "вода́", meaning: "water", partOfSpeech: "noun" },
  { word: "молоко́", meaning: "milk", partOfSpeech: "noun" },
  { word: "чай", meaning: "tea", partOfSpeech: "noun" },
  { word: "ко́фе", meaning: "coffee", partOfSpeech: "noun" },
  { word: "мясо", meaning: "meat", partOfSpeech: "noun" },
  { word: "ры́ба", meaning: "fish", partOfSpeech: "noun" },
  { word: "я́блоко", meaning: "apple", partOfSpeech: "noun" },
  { word: "о́вощ", meaning: "vegetable", partOfSpeech: "noun" },
  { word: "фрукт", meaning: "fruit", partOfSpeech: "noun" },
  { word: "сыр", meaning: "cheese", partOfSpeech: "noun" },
  { word: "яйцо́", meaning: "egg", partOfSpeech: "noun" },
  { word: "соль", meaning: "salt", partOfSpeech: "noun" },
  { word: "са́хар", meaning: "sugar", partOfSpeech: "noun" },
  { word: "суп", meaning: "soup", partOfSpeech: "noun" },

  // Places and travel
  { word: "го́род", meaning: "city", partOfSpeech: "noun" },
  { word: "дере́вня", meaning: "village", partOfSpeech: "noun" },
  { word: "у́лица", meaning: "street", partOfSpeech: "noun" },
  { word: "доро́га", meaning: "road", partOfSpeech: "noun" },
  { word: "магази́н", meaning: "shop", partOfSpeech: "noun" },
  { word: "шко́ла", meaning: "school", partOfSpeech: "noun" },
  { word: "больни́ца", meaning: "hospital", partOfSpeech: "noun" },
  { word: "вокза́л", meaning: "train station", partOfSpeech: "noun" },
  { word: "аэропо́рт", meaning: "airport", partOfSpeech: "noun" },
  { word: "маши́на", meaning: "car", partOfSpeech: "noun" },
  { word: "по́езд", meaning: "train", partOfSpeech: "noun" },
  { word: "самолёт", meaning: "airplane", partOfSpeech: "noun" },
  { word: "рабо́та", meaning: "work", partOfSpeech: "noun" },
  { word: "библиоте́ка", meaning: "library", partOfSpeech: "noun" },
  { word: "музе́й", meaning: "museum", partOfSpeech: "noun" },

  // Time
  { word: "вре́мя", meaning: "time", partOfSpeech: "noun" },
  { word: "день", meaning: "day", partOfSpeech: "noun" },
  { word: "ночь", meaning: "night", partOfSpeech: "noun" },
  { word: "у́тро", meaning: "morning", partOfSpeech: "noun" },
  { word: "ве́чер", meaning: "evening", partOfSpeech: "noun" },
  { word: "неде́ля", meaning: "week", partOfSpeech: "noun" },
  { word: "ме́сяц", meaning: "month", partOfSpeech: "noun" },
  { word: "год", meaning: "year", partOfSpeech: "noun" },
  { word: "сего́дня", meaning: "today", partOfSpeech: "adverb" },
  { word: "за́втра", meaning: "tomorrow", partOfSpeech: "adverb" },
  { word: "вчера́", meaning: "yesterday", partOfSpeech: "adverb" },
  { word: "сейча́с", meaning: "now", partOfSpeech: "adverb" },

  // Nature
  { word: "со́лнце", meaning: "sun", partOfSpeech: "noun" },
  { word: "луна́", meaning: "moon", partOfSpeech: "noun" },
  { word: "не́бо", meaning: "sky", partOfSpeech: "noun" },
  { word: "мо́ре", meaning: "sea", partOfSpeech: "noun" },
  { word: "река́", meaning: "river", partOfSpeech: "noun" },
  { word: "лес", meaning: "forest", partOfSpeech: "noun" },
  { word: "гора́", meaning: "mountain", partOfSpeech: "noun" },
  { word: "земля́", meaning: "earth, land", partOfSpeech: "noun" },
  { word: "снег", meaning: "snow", partOfSpeech: "noun" },
  { word: "дождь", meaning: "rain", partOfSpeech: "noun" },
  { word: "ве́тер", meaning: "wind", partOfSpeech: "noun" },
  { word: "по́года", meaning: "weather", partOfSpeech: "noun" },

  // Colours
  { word: "кра́сный", meaning: "red", partOfSpeech: "adjective" },
  { word: "си́ний", meaning: "blue", partOfSpeech: "adjective" },
  { word: "зелёный", meaning: "green", partOfSpeech: "adjective" },
  { word: "жёлтый", meaning: "yellow", partOfSpeech: "adjective" },
  { word: "чёрный", meaning: "black", partOfSpeech: "adjective" },
  { word: "бе́лый", meaning: "white", partOfSpeech: "adjective" },

  // Adjectives
  { word: "большо́й", meaning: "big", partOfSpeech: "adjective" },
  { word: "ма́ленький", meaning: "small", partOfSpeech: "adjective" },
  { word: "но́вый", meaning: "new", partOfSpeech: "adjective" },
  { word: "ста́рый", meaning: "old", partOfSpeech: "adjective" },
  { word: "хоро́ший", meaning: "good", partOfSpeech: "adjective" },
  { word: "плохо́й", meaning: "bad", partOfSpeech: "adjective" },
  { word: "до́брый", meaning: "kind", partOfSpeech: "adjective" },
  { word: "краси́вый", meaning: "beautiful", partOfSpeech: "adjective" },
  { word: "тру́дный", meaning: "difficult", partOfSpeech: "adjective" },
  { word: "лёгкий", meaning: "easy, light", partOfSpeech: "adjective" },
  { word: "бы́стрый", meaning: "fast", partOfSpeech: "adjective" },
  { word: "ме́дленный", meaning: "slow", partOfSpeech: "adjective" },

  // Verbs
  { word: "быть", meaning: "to be", partOfSpeech: "verb" },
  { word: "име́ть", meaning: "to have", partOfSpeech: "verb" },
  { word: "де́лать", meaning: "to do, to make", partOfSpeech: "verb" },
  { word: "говори́ть", meaning: "to speak", partOfSpeech: "verb" },
  { word: "чита́ть", meaning: "to read", partOfSpeech: "verb" },
  { word: "писа́ть", meaning: "to write", partOfSpeech: "verb" },
  { word: "слу́шать", meaning: "to listen", partOfSpeech: "verb" },
  { word: "смотре́ть", meaning: "to watch, to look", partOfSpeech: "verb" },
  { word: "ви́деть", meaning: "to see", partOfSpeech: "verb" },
  { word: "знать", meaning: "to know", partOfSpeech: "verb" },
  { word: "понима́ть", meaning: "to understand", partOfSpeech: "verb" },
  { word: "учи́ть", meaning: "to study, to teach", partOfSpeech: "verb" },
  { word: "рабо́тать", meaning: "to work", partOfSpeech: "verb" },
  { word: "жи́ть", meaning: "to live", partOfSpeech: "verb" },
  { word: "есть", meaning: "to eat", partOfSpeech: "verb" },
  { word: "пить", meaning: "to drink", partOfSpeech: "verb" },
  { word: "спать", meaning: "to sleep", partOfSpeech: "verb" },
  { word: "идти́", meaning: "to go (on foot)", partOfSpeech: "verb" },
  { word: "е́хать", meaning: "to go (by vehicle)", partOfSpeech: "verb" },
  { word: "дава́ть", meaning: "to give", partOfSpeech: "verb" },
  { word: "брать", meaning: "to take", partOfSpeech: "verb" },
  { word: "люби́ть", meaning: "to love", partOfSpeech: "verb" },
  { word: "хоте́ть", meaning: "to want", partOfSpeech: "verb" },
  { word: "мочь", meaning: "to be able to", partOfSpeech: "verb" },
  { word: "помога́ть", meaning: "to help", partOfSpeech: "verb" },
  { word: "покупа́ть", meaning: "to buy", partOfSpeech: "verb" },
  { word: "открыва́ть", meaning: "to open", partOfSpeech: "verb" },
  { word: "закрыва́ть", meaning: "to close", partOfSpeech: "verb" },

  // Greetings and everyday phrases
  { word: "приве́т", meaning: "hi", partOfSpeech: "interjection" },
  {
    word: "здра́вствуйте",
    meaning: "hello (formal)",
    partOfSpeech: "interjection",
  },
  { word: "до свида́ния", meaning: "goodbye", partOfSpeech: "phrase" },
  { word: "спаси́бо", meaning: "thank you", partOfSpeech: "interjection" },
  {
    word: "пожа́луйста",
    meaning: "please, you're welcome",
    partOfSpeech: "interjection",
  },
  {
    word: "извини́те",
    meaning: "excuse me, sorry",
    partOfSpeech: "interjection",
  },
  { word: "да", meaning: "yes", partOfSpeech: "particle" },
  { word: "нет", meaning: "no", partOfSpeech: "particle" },
  { word: "хорошо́", meaning: "okay, well", partOfSpeech: "adverb" },
  { word: "как дела́", meaning: "how are you", partOfSpeech: "phrase" },

  // Question words and function words
  { word: "кто", meaning: "who", partOfSpeech: "pronoun" },
  { word: "что", meaning: "what", partOfSpeech: "pronoun" },
  { word: "где", meaning: "where", partOfSpeech: "adverb" },
  { word: "когда́", meaning: "when", partOfSpeech: "adverb" },
  { word: "почему́", meaning: "why", partOfSpeech: "adverb" },
  { word: "как", meaning: "how", partOfSpeech: "adverb" },
  { word: "я", meaning: "I", partOfSpeech: "pronoun" },
  { word: "ты", meaning: "you (informal)", partOfSpeech: "pronoun" },
  { word: "он", meaning: "he", partOfSpeech: "pronoun" },
  { word: "она́", meaning: "she", partOfSpeech: "pronoun" },
  { word: "мы", meaning: "we", partOfSpeech: "pronoun" },
  { word: "они́", meaning: "they", partOfSpeech: "pronoun" },
];

const items: readonly VocabularyLearningItem[] = words.map((word, index) => {
  return {
    id: `ru:vocabulary:core:${String(index + 1).padStart(4, "0")}`,
    languageId: "ru",
    type: "vocabulary",
    collectionId: russianVocabularyMetadata.id,
    tags: ["core", "foundation"],
    level: "beginner",
    data: {
      word: word.word,
      meanings: [word.meaning],
      ...(word.partOfSpeech === undefined
        ? {}
        : { partOfSpeech: [word.partOfSpeech] }),
    },
  };
});

export const russianVocabularyCollection: ContentCollection<VocabularyLearningItem> =
  {
    ...russianVocabularyMetadata,
    source: "builtin",
    items,
  };
