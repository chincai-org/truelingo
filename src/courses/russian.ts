import { russianReadingIds } from "../content/builtin/russian/reading";
import { russianSentenceIds } from "../content/builtin/russian/sentences";
import { russianVocabularyIds } from "../content/builtin/russian/vocabulary";
import type { Course } from "./types";

/**
 * Russian courses reference shared content by ID, so a lesson never duplicates
 * a word, sentence, or grammar point and course progress stays independent from
 * SRS progress. Seven courses hold 65 lessons over 775 Russian items.
 */
function range(
  prefix: string,
  start: number,
  count: number,
): readonly string[] {
  return Array.from(
    { length: count },
    (_, index) => `${prefix}:${String(start + index).padStart(4, "0")}`,
  );
}

function take(ids: readonly string[], count: number): readonly string[] {
  return ids.slice(0, count);
}

export const russianCourses: readonly Course[] = [
  {
    id: "ru-alphabet-starter",
    languageId: "ru",
    title: "Cyrillic Starter",
    description:
      "Learn all 33 letters, then read your first Russian words. No prior Cyrillic knowledge is assumed.",
    level: "A1",
    sections: [
      {
        id: "ru-alphabet-starter-letters",
        title: "The alphabet",
        description: "All 33 letters in four short groups.",
        lessons: [
          {
            id: "ru-alphabet-letters-1",
            title: "Letters а to з",
            summary: "The first nine letters: а б в г д е ё ж з.",
            explanation:
              "Russian is written with the Cyrillic alphabet. Each letter stands for one sound, so once you know the letters you can read almost any word aloud. Ё always carries the stress.",
            itemIds: range("ru:alphabet:letter", 1, 9),
            exerciseType: "flashcard",
          },
          {
            id: "ru-alphabet-letters-2",
            title: "Letters и to п",
            summary: "и й к л м н о п.",
            explanation:
              "Some Cyrillic letters look like Latin ones but sound different: н is n, р is a rolled r, and с is s. Read them as Russian sounds, not as Latin letters.",
            itemIds: range("ru:alphabet:letter", 10, 8),
            exerciseType: "flashcard",
          },
          {
            id: "ru-alphabet-letters-3",
            title: "Letters р to ч",
            summary: "р с т у ф х ц ч.",
            explanation:
              "Х is a raspy kh, ц is ts, and ч is ch. These four sounds do not all exist in English, so say them slowly at first.",
            itemIds: range("ru:alphabet:letter", 18, 8),
            exerciseType: "flashcard",
          },
          {
            id: "ru-alphabet-letters-4",
            title: "Letters ш to я",
            summary: "ш щ ъ ы ь э ю я, including the two signs.",
            explanation:
              "The hard sign ъ and soft sign ь have no sound of their own. They change how the neighbouring consonant sounds. Щ is a long soft sh, and ы is a hard i made further back in the mouth.",
            itemIds: range("ru:alphabet:letter", 26, 8),
            exerciseType: "flashcard",
          },
        ],
      },
      {
        id: "ru-alphabet-starter-reading",
        title: "First words",
        description: "Put the letters together and read real words.",
        lessons: [
          {
            id: "ru-alphabet-first-words",
            title: "People and food",
            summary: "Read ма́ма, па́па, брат, хлеб, вода́, and more.",
            explanation:
              "Read each word aloud letter by letter, then say it as one word. The stress mark shows which vowel to emphasise; it is not written in ordinary Russian text.",
            itemIds: [
              ...take(russianVocabularyIds("family"), 8),
              ...take(russianVocabularyIds("food"), 4),
            ],
            exerciseType: "flashcard",
          },
        ],
      },
    ],
  },
  {
    id: "ru-everyday-basics",
    languageId: "ru",
    title: "Everyday Russian",
    description:
      "Numbers, family, everyday objects, food, greetings, and the question words you need in the first week.",
    level: "A1",
    sections: [
      {
        id: "ru-everyday-numbers",
        title: "Numbers",
        description: "Count from zero to one thousand.",
        lessons: [
          {
            id: "ru-numbers-0-10",
            title: "Numbers 0 to 10",
            summary: "Ноль through де́сять.",
            explanation:
              "Russian numbers one and two change with gender: оди́н дом, одна́ кни́га, два сту́ла, две кни́ги. You will meet the other forms later.",
            itemIds: range("ru:counter:number", 1, 11),
            exerciseType: "typed",
          },
          {
            id: "ru-numbers-11-20",
            title: "Numbers 11 to 20",
            summary: "Eleven through twenty.",
            explanation:
              "The numbers from eleven to nineteen are built on one to nine with the ending -надцать, with small spelling changes.",
            itemIds: range("ru:counter:number", 12, 10),
            exerciseType: "typed",
          },
          {
            id: "ru-numbers-21-29",
            title: "Numbers 21 to 29",
            summary: "Twenty-one through twenty-nine.",
            explanation:
              "Say the tens first, then the unit: два́дцать оди́н, два́дцать два. The unit still agrees with the noun.",
            itemIds: range("ru:counter:number", 22, 9),
            exerciseType: "typed",
          },
          {
            id: "ru-numbers-tens",
            title: "Tens and hundreds",
            summary: "Thirty, forty, fifty, and up to one thousand.",
            explanation:
              "The tens from fifty to eighty are compounds, but forty (со́рок) and ninety (девяно́сто) are irregular. Сто is one hundred and ты́сяча is one thousand.",
            itemIds: range("ru:counter:number", 31, 9),
            exerciseType: "typed",
          },
        ],
      },
      {
        id: "ru-everyday-words",
        title: "Core words",
        description: "People, things, food, greetings, and questions.",
        lessons: [
          {
            id: "ru-words-family",
            title: "Family",
            summary: "Mother, father, brother, sister, and family.",
            explanation:
              "Learn each noun with its gender. Gender decides which form of an adjective and which past-tense verb you use with it.",
            itemIds: russianVocabularyIds("family"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-words-people",
            title: "People around you",
            summary: "Grandparents, husband, wife, neighbours, and jobs.",
            explanation:
              "Many job words change for gender: учи́тель and учи́тельница, студе́нт and студе́нтка. Start with the dictionary form and notice the pattern.",
            itemIds: russianVocabularyIds("people"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-words-objects",
            title: "Things around you",
            summary: "House, table, book, phone, and clothing.",
            explanation:
              "Learn each object with its gender. A masculine noun takes мой, a feminine noun моя́, and a neuter noun моё.",
            itemIds: russianVocabularyIds("objects"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-words-food",
            title: "Food and drink",
            summary: "Bread, water, tea, and everyday foods.",
            explanation:
              "Food words are a good place to practise reading, because many are short and use the letters from the alphabet course.",
            itemIds: russianVocabularyIds("food"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-words-greetings",
            title: "Greetings and phrases",
            summary: "Приве́т, спаси́бо, and how are you.",
            explanation:
              "Greetings show the two levels of politeness: ты for people you know well, вы for strangers and anyone older. The verb ending changes with it.",
            itemIds: russianVocabularyIds("phrases"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-words-questions",
            title: "Question words and pronouns",
            summary: "Who, what, where, when, why, and how.",
            explanation:
              "Russian question words are the same words you use as conjunctions. Кто asks about a person, что asks about a thing.",
            itemIds: russianVocabularyIds("function"),
            exerciseType: "flashcard",
          },
        ],
      },
    ],
  },
  {
    id: "ru-everyday-life",
    languageId: "ru",
    title: "Everyday Life",
    description:
      "Build the vocabulary for home, city, food, shopping, time, weather, work, technology, and feelings.",
    level: "A2",
    sections: [
      {
        id: "ru-life-home-city",
        title: "Home and city",
        description: "Rooms, furniture, streets, transport, and clothing.",
        lessons: [
          {
            id: "ru-life-home",
            title: "At home",
            summary: "Kitchen, bedroom, furniture, and household things.",
            explanation:
              "Prepositions come with cases, so learn each room as a word first. Later you will say в ку́хне (in the kitchen) with the prepositional case.",
            itemIds: russianVocabularyIds("home"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-life-city",
            title: "In the city",
            summary: "Park, bank, post office, transport, and tickets.",
            explanation:
              "Где нахо́дится…? asks where something is. Most city places take на or в with the prepositional case when you say where you are.",
            itemIds: russianVocabularyIds("city"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-life-clothing",
            title: "Clothing",
            summary: "Hat, jacket, trousers, shoes, and a suit.",
            explanation:
              "Several clothing words are plural-only: брю́ки, носки́, перча́тки. They take plural adjectives and verbs.",
            itemIds: russianVocabularyIds("clothing"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-life-body",
            title: "Body and health",
            summary: "Head, hand, heart, health, and medicine.",
            explanation:
              "У меня́ боли́т голова́ means “my head hurts”, literally “at me the head hurts”. The body part is the subject.",
            itemIds: russianVocabularyIds("body"),
            exerciseType: "flashcard",
          },
        ],
      },
      {
        id: "ru-life-food-shopping",
        title: "Food and shopping",
        description: "Meals, ingredients, money, and technology.",
        lessons: [
          {
            id: "ru-life-food-extra",
            title: "Meals and ingredients",
            summary: "Breakfast, lunch, dinner, vegetables, and drinks.",
            explanation:
              "За́втрак, обе́д, and у́жин are nouns; за́втракать, обе́дать, and у́жинать are the verbs. Notice the shared roots.",
            itemIds: russianVocabularyIds("food-extra"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-life-shopping",
            title: "Shopping and money",
            summary: "Price, discount, checkout, wallet, and gift.",
            explanation:
              "Ско́лько сто́ит…? asks the price of one thing. Use ско́лько сто́ят…? for a plural noun.",
            itemIds: russianVocabularyIds("shopping"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-life-tech",
            title: "Technology",
            summary: "Screen, app, photo, music, and password.",
            explanation:
              "Many technology words are international: компью́тер, интерне́т, сайт, приложе́ние. Their gender often follows the ending.",
            itemIds: russianVocabularyIds("tech"),
            exerciseType: "flashcard",
          },
        ],
      },
      {
        id: "ru-life-time-nature",
        title: "Time and nature",
        description: "Calendar, seasons, weather, animals, and adverbs.",
        lessons: [
          {
            id: "ru-life-calendar",
            title: "Calendar and seasons",
            summary: "Days, months, hours, and the four seasons.",
            explanation:
              "Days and months are masculine nouns. In January is в январе́, with the prepositional case.",
            itemIds: russianVocabularyIds("calendar"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-life-weather",
            title: "Weather and nature",
            summary: "Sun, rain, snow, trees, and stars.",
            explanation:
              "Weather sentences often have no subject: Хо́лодно (it is cold), Идёт дождь (rain is falling).",
            itemIds: [
              ...russianVocabularyIds("weather-nature"),
              ...russianVocabularyIds("nature"),
            ],
            exerciseType: "flashcard",
          },
          {
            id: "ru-life-animals",
            title: "Animals",
            summary: "Dog, cat, bird, horse, bear, and tiger.",
            explanation:
              "Animal nouns have gender like any other noun. Соба́ка is feminine even when it means a male dog.",
            itemIds: russianVocabularyIds("animals"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-life-adverbs",
            title: "Adverbs of time and manner",
            summary: "Always, never, often, here, quickly, and late.",
            explanation:
              "Adverbs do not change for gender or number. Place them before the word they modify or at the start of the sentence.",
            itemIds: russianVocabularyIds("adverbs"),
            exerciseType: "flashcard",
          },
        ],
      },
      {
        id: "ru-life-people-feelings",
        title: "People, work, and feelings",
        description: "Relationships, school, jobs, travel, and emotions.",
        lessons: [
          {
            id: "ru-life-emotions",
            title: "Emotions",
            summary: "Joy, love, fear, hope, and mood.",
            explanation:
              "Мне гру́стно means “I am sad”, literally “to me it is sad”. The person takes the dative case.",
            itemIds: russianVocabularyIds("emotions"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-life-school-work",
            title: "School and work",
            summary: "Lesson, exam, office, project, and salary.",
            explanation:
              "Учи́ться means to study; учи́ть means to study something or to teach. Рабо́тать is to work, and рабо́та is work.",
            itemIds: russianVocabularyIds("school-work"),
            exerciseType: "flashcard",
          },
          {
            id: "ru-life-travel",
            title: "Travel words",
            summary: "Country, journey, suitcase, map, and directions.",
            explanation:
              "Я из… states where you are from and takes the genitive case: из Росси́и, из Москвы́.",
            itemIds: russianVocabularyIds("travel"),
            exerciseType: "flashcard",
          },
        ],
      },
    ],
  },
  {
    id: "ru-grammar-foundations",
    languageId: "ru",
    title: "Russian Grammar Foundations",
    description:
      "Gender, plurals, pronouns, present and past tense, aspect, modals, and the sentence patterns behind everyday Russian.",
    level: "A2",
    sections: [
      {
        id: "ru-grammar-nouns",
        title: "Nouns and pronouns",
        description: "Gender, plurals, adjectives, and politeness.",
        lessons: [
          {
            id: "ru-grammar-gender",
            title: "Noun gender",
            summary: "Masculine, feminine, and neuter nouns.",
            explanation:
              "Every Russian noun has a gender. The ending usually shows it: a consonant is masculine, -а or -я is feminine, and -о or -е is neuter.",
            itemIds: [
              "ru:grammar:gender-masculine",
              "ru:grammar:gender-feminine",
              "ru:grammar:gender-neuter",
            ],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-grammar-plurals-adjectives",
            title: "Plurals and adjectives",
            summary: "Make nouns plural and agree adjectives.",
            explanation:
              "Adjectives copy the gender and number of their noun. Learn the four forms together: но́вый дом, но́вая кни́га, но́вое окно́, но́вые кни́ги.",
            itemIds: [
              "ru:grammar:plural-nouns",
              "ru:grammar:adjective-agreement",
            ],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-grammar-pronouns",
            title: "Pronouns and possessives",
            summary: "Я, ты, он, мой, наш, and their forms.",
            explanation:
              "Pronouns change with the verb, and possessives agree with the thing owned, not with the owner.",
            itemIds: [
              "ru:grammar:personal-pronouns",
              "ru:grammar:possessive-pronouns",
            ],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-grammar-politeness",
            title: "Ты, вы, and polite requests",
            summary: "Choose the right “you” and ask politely.",
            explanation:
              "Use ты with people you know and вы with strangers or in formal settings. Requests become polite with пожа́луйста or не могли́ бы вы….",
            itemIds: ["ru:grammar:ty-vy", "ru:grammar:polite-requests"],
            exerciseType: "fill-blank",
          },
        ],
      },
      {
        id: "ru-grammar-verbs",
        title: "Verbs",
        description: "Tense, aspect, mood, and motion.",
        lessons: [
          {
            id: "ru-grammar-present",
            title: "Present tense",
            summary: "The two conjugation patterns.",
            explanation:
              "Most verbs belong to one of two conjugations. Learn the endings with a model verb, then apply them to new verbs.",
            itemIds: ["ru:grammar:present-first", "ru:grammar:present-second"],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-grammar-past-future",
            title: "Past and future",
            summary: "Past gender endings and the буду future.",
            explanation:
              "The past tense agrees with gender, not person. The imperfective future uses бу́ду plus the infinitive.",
            itemIds: ["ru:grammar:past-tense", "ru:grammar:future-budu"],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-grammar-aspect-reflexive",
            title: "Aspect and reflexive verbs",
            summary: "Completed versus ongoing, and verbs in -ся.",
            explanation:
              "Aspect is a core Russian idea: one verb describes the process and its pair describes the completed result. Reflexive verbs add -ся when the action returns to the subject.",
            itemIds: ["ru:grammar:aspect", "ru:grammar:reflexive"],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-grammar-modals",
            title: "Imperatives and modals",
            summary: "Commands, permission, and necessity.",
            explanation:
              "Мо́жно asks permission, нельзя́ forbids, and ну́жно states a need. The imperative handles direct requests.",
            itemIds: [
              "ru:grammar:imperative",
              "ru:grammar:mozhno",
              "ru:grammar:nuzhno",
            ],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-grammar-possession",
            title: "Have and there is",
            summary: "У меня́ есть and existence with есть.",
            explanation:
              "Russian has no verb “to have” in the English sense. It uses у + genitive + есть, literally “by me there is”.",
            itemIds: ["ru:grammar:u-menya-est", "ru:grammar:est-there-is"],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-grammar-motion",
            title: "Going on foot or by vehicle",
            summary: "Идти́, е́хать, ходи́ть, and е́здить.",
            explanation:
              "Choose the verb by how you travel and whether the journey is one direction now or repeated.",
            itemIds: ["ru:grammar:motion-idti-ehat"],
            exerciseType: "fill-blank",
          },
        ],
      },
      {
        id: "ru-grammar-sentences",
        title: "Questions and negation",
        description: "Build statements, questions, and negatives.",
        lessons: [
          {
            id: "ru-grammar-questions",
            title: "Questions and negation",
            summary: "Intonation, question words, and не.",
            explanation:
              "A yes/no question needs only rising intonation. Question words come first, and не goes directly before the negated word.",
            itemIds: [
              "ru:grammar:negation",
              "ru:grammar:yes-no-questions",
              "ru:grammar:question-words",
              "ru:grammar:word-order",
            ],
            exerciseType: "fill-blank",
          },
        ],
      },
    ],
  },
  {
    id: "ru-cases",
    languageId: "ru",
    title: "Russian Cases in Use",
    description:
      "The six cases with the prepositions and patterns that use them, plus time, dates, comparison, and complex sentences.",
    level: "B1",
    sections: [
      {
        id: "ru-cases-objects",
        title: "Objects and possession",
        description: "Accusative and genitive.",
        lessons: [
          {
            id: "ru-cases-accusative",
            title: "Accusative",
            summary: "Mark the direct object, including people.",
            explanation:
              "The accusative answers кого? or что? Feminine nouns take -у, and animate masculine nouns take the genitive ending.",
            itemIds: [
              "ru:grammar:accusative-inanimate",
              "ru:grammar:accusative-animate",
            ],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-cases-genitive",
            title: "Genitive",
            summary: "Possession, absence, and “from”.",
            explanation:
              "The genitive answers кого? or чего? It follows нет, у, из, от, and без, and it marks the owner in “X's Y”.",
            itemIds: [
              "ru:grammar:genitive-singular",
              "ru:grammar:genitive-negation",
            ],
            exerciseType: "fill-blank",
          },
        ],
      },
      {
        id: "ru-cases-relations",
        title: "Receivers, tools, and places",
        description: "Dative, instrumental, and prepositional.",
        lessons: [
          {
            id: "ru-cases-dative",
            title: "Dative",
            summary: "To whom, for whom, and with помога́ть.",
            explanation:
              "The dative answers кому? It marks the receiver of an action and the person who experiences a state.",
            itemIds: ["ru:grammar:dative-singular"],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-cases-instrumental",
            title: "Instrumental",
            summary: "With someone or by means of something.",
            explanation:
              "The instrumental answers кем? or чем? It marks tools, companions after с, and professions after рабо́тать.",
            itemIds: ["ru:grammar:instrumental-singular"],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-cases-prepositional",
            title: "Prepositional",
            summary: "Where something is and what you talk about.",
            explanation:
              "The prepositional is used only after a preposition: в, на, or о. It marks location, not direction.",
            itemIds: ["ru:grammar:prepositional-singular"],
            exerciseType: "fill-blank",
          },
        ],
      },
      {
        id: "ru-cases-prepositions",
        title: "Prepositions and time",
        description: "В, на, с, из, time, and dates.",
        lessons: [
          {
            id: "ru-cases-v-na",
            title: "В and на",
            summary: "Direction versus location.",
            explanation:
              "Both в and на take the accusative for direction and the prepositional for location. The preposition chooses the meaning; the case shows whether you are moving or staying.",
            itemIds: ["ru:grammar:preposition-v", "ru:grammar:preposition-na"],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-cases-with-from",
            title: "С and из",
            summary: "With, and from.",
            explanation:
              "С + instrumental means “with”. Из and от + genitive mean “from”, for places and people respectively.",
            itemIds: ["ru:grammar:preposition-s", "ru:grammar:preposition-iz"],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-cases-time",
            title: "Time and dates",
            summary: "Clock time, months, and ordinal dates.",
            explanation:
              "Clock time uses в + accusative. Months use в + prepositional. Dates use a neuter ordinal plus the genitive month.",
            itemIds: [
              "ru:grammar:time-expressions",
              "ru:grammar:dates-ordinals",
            ],
            exerciseType: "fill-blank",
          },
        ],
      },
      {
        id: "ru-cases-sentences",
        title: "Connecting ideas",
        description: "Comparison, conjunctions, relative clauses, and wishes.",
        lessons: [
          {
            id: "ru-cases-comparison",
            title: "Comparison, conjunctions, and clauses",
            summary: "Better, because, but, which, and would.",
            explanation:
              "These patterns turn separate sentences into natural speech. Notice how кото́рый agrees with its noun and how бы marks a hypothetical.",
            itemIds: [
              "ru:grammar:comparatives",
              "ru:grammar:conjunctions",
              "ru:grammar:because",
              "ru:grammar:relative-kotory",
              "ru:grammar:conditional-by",
            ],
            exerciseType: "fill-blank",
          },
          {
            id: "ru-cases-infinitive-numbers",
            title: "Infinitives and numbers",
            summary: "Хочу́ учи́ться, оди́н дом, две кни́ги.",
            explanation:
              "Modal words take a plain infinitive. Numbers one and two agree with the gender of the noun.",
            itemIds: [
              "ru:grammar:infinitive-constructions",
              "ru:grammar:numbers-gender",
            ],
            exerciseType: "fill-blank",
          },
        ],
      },
    ],
  },
  {
    id: "ru-conversation",
    languageId: "ru",
    title: "Russian Conversation",
    description:
      "120 everyday sentences for greetings, family, food, city, shopping, travel, routine, work, health, weather, and plans.",
    level: "A2",
    sections: [
      {
        id: "ru-conversation-everyday",
        title: "Everyday situations",
        description: "Greet people, meet them, and talk about your day.",
        lessons: [
          {
            id: "ru-conversation-greetings",
            title: "Greetings",
            summary: "Hello, goodbye, and how are you.",
            explanation:
              "Match the greeting to the time of day and the level of politeness. До́брое у́тро is morning, до́брый день is afternoon, and до́брый ве́чер is evening.",
            itemIds: russianSentenceIds("greetings"),
            exerciseType: "sentence-ordering",
          },
          {
            id: "ru-conversation-introductions",
            title: "Introductions",
            summary: "Names, countries, and languages.",
            explanation:
              "Меня́ зову́т… introduces your name. Я из… states your country or city and needs the genitive case.",
            itemIds: russianSentenceIds("introductions"),
            exerciseType: "sentence-ordering",
          },
          {
            id: "ru-conversation-family",
            title: "Family and friends",
            summary: "Talk about the people in your life.",
            explanation:
              "У меня́ есть… states what you have. Use у неё, у него́, and у них for other people.",
            itemIds: russianSentenceIds("family"),
            exerciseType: "sentence-ordering",
          },
          {
            id: "ru-conversation-food",
            title: "Food and cafes",
            summary: "Order, ask the price, and pay.",
            explanation:
              "Да́йте, пожа́луйста… is a polite order. Счёт, пожа́луйста asks for the bill.",
            itemIds: russianSentenceIds("food"),
            exerciseType: "sentence-ordering",
          },
          {
            id: "ru-conversation-city",
            title: "City and directions",
            summary: "Ask where something is and follow directions.",
            explanation:
              "Где нахо́дится…? asks for a location. Иди́те пря́мо, поверни́те нале́во, and поверни́те напра́во are the directions you will hear.",
            itemIds: russianSentenceIds("city"),
            exerciseType: "sentence-ordering",
          },
          {
            id: "ru-conversation-shopping",
            title: "Shopping",
            summary: "Sizes, prices, and paying by card.",
            explanation:
              "Ско́лько э́то сто́ит? asks the price. Э́тот разме́р ма́ленький says the size is small.",
            itemIds: russianSentenceIds("shopping"),
            exerciseType: "sentence-ordering",
          },
          {
            id: "ru-conversation-travel",
            title: "Travel",
            summary: "Tickets, hotels, and excursions.",
            explanation:
              "Когда́ ухо́дит по́езд? asks the departure time. Notice the verb уходи́ть for trains and transport.",
            itemIds: russianSentenceIds("travel"),
            exerciseType: "sentence-ordering",
          },
          {
            id: "ru-conversation-routine",
            title: "Daily routine",
            summary: "Morning to night.",
            explanation:
              "Use в + accusative for clock time: в семь часо́в. Reflexive verbs such as умыва́ться and одева́ться describe your morning.",
            itemIds: russianSentenceIds("routine"),
            exerciseType: "sentence-ordering",
          },
        ],
      },
      {
        id: "ru-conversation-life",
        title: "Work, health, and plans",
        description: "Talk about study, work, health, weather, and the future.",
        lessons: [
          {
            id: "ru-conversation-work",
            title: "Work and study",
            summary: "University, exams, meetings, and projects.",
            explanation:
              "Я учу́сь в… means I study at. Я рабо́таю… can be followed by an instrumental profession: инжене́ром.",
            itemIds: russianSentenceIds("work-study"),
            exerciseType: "sentence-ordering",
          },
          {
            id: "ru-conversation-health",
            title: "Health",
            summary: "Say what hurts and ask for a pharmacy.",
            explanation:
              "У меня́ боли́т… states what hurts. Мне ну́жно к врачу́ means I need to see a doctor.",
            itemIds: russianSentenceIds("health"),
            exerciseType: "sentence-ordering",
          },
          {
            id: "ru-conversation-weather",
            title: "Weather and seasons",
            summary: "Cold, rain, snow, sun, and the seasons.",
            explanation:
              "Идёт дождь and идёт снег use идти́ literally: rain or snow “goes”. Season words take the instrumental for “in summer”: ле́том.",
            itemIds: russianSentenceIds("weather"),
            exerciseType: "sentence-ordering",
          },
          {
            id: "ru-conversation-past-future",
            title: "Past and future",
            summary: "What you did and what you will do.",
            explanation:
              "The past tense agrees with gender: я была́, я пошёл. The future of imperfective verbs uses бу́ду + infinitive.",
            itemIds: russianSentenceIds("past-future"),
            exerciseType: "sentence-ordering",
          },
        ],
      },
    ],
  },
  {
    id: "ru-reading",
    languageId: "ru",
    title: "Russian Reading",
    description:
      "Read twelve short passages and answer questions about family, daily life, shopping, travel, health, and plans.",
    level: "B1",
    sections: [
      {
        id: "ru-reading-everyday",
        title: "Everyday reading",
        description: "Short passages about ordinary life.",
        lessons: [
          {
            id: "ru-reading-people",
            title: "People and home",
            summary: "Family, daily routine, and the city.",
            explanation:
              "Read the whole passage before looking at the choices. The answer is stated directly in the text.",
            itemIds: russianReadingIds.slice(0, 4),
            exerciseType: "comprehension",
          },
          {
            id: "ru-reading-out",
            title: "Out and about",
            summary: "Shopping, cafes, weather, and travel.",
            explanation:
              "Look for the question word in the prompt, then find the sentence that answers it.",
            itemIds: russianReadingIds.slice(4, 8),
            exerciseType: "comprehension",
          },
          {
            id: "ru-reading-plans",
            title: "Work, health, and plans",
            summary: "Jobs, illness, food, and summer plans.",
            explanation:
              "Pay attention to tense: вчера́ signals the past, за́втра and ле́том can signal the future.",
            itemIds: russianReadingIds.slice(8, 12),
            exerciseType: "comprehension",
          },
        ],
      },
    ],
  },
];
