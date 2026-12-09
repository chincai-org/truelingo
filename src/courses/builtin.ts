import { russianCourses } from "./russian";
import type { Course } from "./types";

/**
 * Built-in courses are declarative. Lessons reference existing learning item
 * IDs from the content registry, so a course never duplicates content and
 * course progress stays independent from SRS progress.
 */
const japaneseCourses: readonly Course[] = [
  {
    id: "ja-kana-starter",
    languageId: "ja",
    title: "Kana Starter",
    description:
      "Recognise the two Japanese kana scripts, read your first characters, and connect katakana to everyday loanwords.",
    level: "beginner",
    sections: [
      {
        id: "ja-kana-starter-hiragana",
        title: "Hiragana",
        description: "Start with vowels and the first two consonant rows.",
        lessons: [
          {
            id: "ja-kana-starter-hiragana-vowels",
            title: "Hiragana vowels",
            summary: "Read あ い う え お and type their romaji.",
            explanation:
              "Hiragana is the first script used for native Japanese words and grammar. Every hiragana syllable ends in a vowel, so the five vowels are the foundation for every row that follows.",
            itemIds: [
              "ja:kana:hiragana:vowel:0001",
              "ja:kana:hiragana:vowel:0002",
              "ja:kana:hiragana:vowel:0003",
              "ja:kana:hiragana:vowel:0004",
              "ja:kana:hiragana:vowel:0005",
            ],
            exerciseType: "typed",
          },
          {
            id: "ja-kana-starter-hiragana-k-row",
            title: "The k row",
            summary: "Read か き く け こ.",
            explanation:
              "The k row combines the five vowels with the k sound. Type the romaji when you see each character.",
            itemIds: [
              "ja:kana:hiragana:basic:0006",
              "ja:kana:hiragana:basic:0007",
              "ja:kana:hiragana:basic:0008",
              "ja:kana:hiragana:basic:0009",
              "ja:kana:hiragana:basic:0010",
            ],
            exerciseType: "typed",
          },
          {
            id: "ja-kana-starter-hiragana-s-row",
            title: "The s row",
            summary: "Read さ し す せ そ.",
            explanation:
              "The s row introduces し, read shi rather than si. The other characters follow the same vowel pattern you have already practised.",
            itemIds: [
              "ja:kana:hiragana:basic:0011",
              "ja:kana:hiragana:basic:0012",
              "ja:kana:hiragana:basic:0013",
              "ja:kana:hiragana:basic:0014",
              "ja:kana:hiragana:basic:0015",
            ],
            exerciseType: "typed",
          },
        ],
      },
      {
        id: "ja-kana-starter-katakana",
        title: "Katakana",
        description: "Apply the same vowel pattern to the second script.",
        lessons: [
          {
            id: "ja-kana-starter-katakana-vowels",
            title: "Katakana vowels",
            summary: "Read ア イ ウ エ オ.",
            explanation:
              "Katakana is used for loanwords, names, and emphasis. Its vowels carry the same sounds as hiragana but have different shapes.",
            itemIds: [
              "ja:kana:katakana:basic:0001",
              "ja:kana:katakana:basic:0002",
              "ja:kana:katakana:basic:0003",
              "ja:kana:katakana:basic:0004",
              "ja:kana:katakana:basic:0005",
            ],
            exerciseType: "typed",
          },
          {
            id: "ja-kana-starter-katakana-loanwords",
            title: "Everyday loanwords",
            summary: "Read common katakana words such as コーヒー and パン.",
            explanation:
              "Katakana loanwords are usually written exactly as they are pronounced. Read each word, then type its kana reading.",
            itemIds: [
              "ja:vocabulary:katakana:0001",
              "ja:vocabulary:katakana:0002",
              "ja:vocabulary:katakana:0003",
              "ja:vocabulary:katakana:0004",
              "ja:vocabulary:katakana:0005",
              "ja:vocabulary:katakana:0006",
            ],
            exerciseType: "typed",
          },
        ],
      },
    ],
  },
  {
    id: "ja-everyday-basics",
    languageId: "ja",
    title: "Everyday Japanese",
    description:
      "Build practical vocabulary for numbers, counters, the calendar, and the katakana words you meet every day.",
    level: "beginner",
    sections: [
      {
        id: "ja-everyday-numbers",
        title: "Numbers and time",
        description: "Count from one to ten and use the most common counters.",
        lessons: [
          {
            id: "ja-everyday-numbers-plain",
            title: "Numbers one to ten",
            summary: "Read the basic Japanese numbers.",
            explanation:
              "Japanese numbers follow a regular pattern, with a few sound changes that appear again when counters are attached.",
            itemIds: [
              "ja:counter:number:00001",
              "ja:counter:number:00002",
              "ja:counter:number:00003",
              "ja:counter:number:00004",
              "ja:counter:number:00005",
              "ja:counter:number:00006",
              "ja:counter:number:00007",
              "ja:counter:number:00008",
              "ja:counter:number:00009",
              "ja:counter:number:00010",
            ],
            exerciseType: "typed",
          },
          {
            id: "ja-everyday-numbers-people",
            title: "Counting people",
            summary:
              "Use 人 with the irregular readings for one and two people.",
            explanation:
              "The counter 人 counts people. One and two are irregular: ひとり and ふたり. Four and seven also change their final sound.",
            itemIds: [
              "ja:counter:people:00001",
              "ja:counter:people:00002",
              "ja:counter:people:00003",
              "ja:counter:people:00004",
              "ja:counter:people:00005",
            ],
            exerciseType: "typed",
          },
          {
            id: "ja-everyday-numbers-long-objects",
            title: "Counting long objects",
            summary: "Use 本 with its ほん、ぼん、ぽん changes.",
            explanation:
              "The counter 本 counts long, thin objects such as pens and bottles. Listen for the change from ほん to ぼん after 三 and to ぽん after 一, 六, 八, and 十.",
            itemIds: [
              "ja:counter:hon:00001",
              "ja:counter:hon:00002",
              "ja:counter:hon:00003",
              "ja:counter:hon:00006",
              "ja:counter:hon:00008",
              "ja:counter:hon:00010",
            ],
            exerciseType: "typed",
          },
        ],
      },
      {
        id: "ja-everyday-daily-life",
        title: "Daily life",
        description: "Use days, loanwords, and common sound patterns.",
        lessons: [
          {
            id: "ja-everyday-calendar",
            title: "Days of the week",
            summary: "Read 月曜日 through 日曜日.",
            explanation:
              "Each day of the week combines a natural element with 曜日. The readings are regular once you know the seven element names.",
            itemIds: [
              "ja:vocabulary:calendar:0001",
              "ja:vocabulary:calendar:0002",
              "ja:vocabulary:calendar:0003",
              "ja:vocabulary:calendar:0004",
              "ja:vocabulary:calendar:0005",
              "ja:vocabulary:calendar:0006",
              "ja:vocabulary:calendar:0007",
            ],
            exerciseType: "typed",
          },
          {
            id: "ja-everyday-loanwords",
            title: "Places and travel",
            summary:
              "Read katakana words for restaurants, hotels, taxis, and buses.",
            explanation:
              "Loanwords often describe modern places and transport. Read the katakana word and type its reading.",
            itemIds: [
              "ja:vocabulary:katakana:0007",
              "ja:vocabulary:katakana:0008",
              "ja:vocabulary:katakana:0009",
              "ja:vocabulary:katakana:0010",
              "ja:vocabulary:katakana:0011",
              "ja:vocabulary:katakana:0012",
            ],
            exerciseType: "typed",
          },
          {
            id: "ja-everyday-gemination",
            title: "Small tsu and long sounds",
            summary: "Practise words with っ and long vowels.",
            explanation:
              "A small っ holds the next consonant for one beat. The timing is part of the word, so read each example carefully before you answer.",
            itemIds: [
              "ja:vocabulary:gemination:0001",
              "ja:vocabulary:gemination:0002",
              "ja:vocabulary:gemination:0003",
              "ja:vocabulary:gemination:0004",
              "ja:vocabulary:gemination:0005",
              "ja:vocabulary:gemination:0006",
            ],
            exerciseType: "typed",
          },
        ],
      },
    ],
  },
  {
    id: "ja-foundations",
    languageId: "ja",
    title: "Japanese Foundations",
    description:
      "Connect particles, sentence patterns, conjugation, and short reading passages into a working foundation.",
    level: "beginner",
    sections: [
      {
        id: "ja-foundations-grammar",
        title: "Grammar",
        description: "Use the core particles in complete sentence patterns.",
        lessons: [
          {
            id: "ja-foundations-particles-topic",
            title: "Topic and subject",
            summary: "Practise は, が, を, and に.",
            explanation:
              "Particles show the role of each word in a sentence. は marks the topic, が marks the subject, を marks the direct object, and に marks a destination or point in time.",
            itemIds: [
              "ja:grammar:particles:0001",
              "ja:grammar:particles:0002",
              "ja:grammar:particles:0003",
              "ja:grammar:particles:0004",
            ],
            exerciseType: "fill-blank",
          },
          {
            id: "ja-foundations-particles-place",
            title: "Place and connection",
            summary: "Practise で, へ, と, and も.",
            explanation:
              "で marks where an action happens or the means used, へ marks direction, と joins nouns or marks a companion, and も adds the meaning of also.",
            itemIds: [
              "ja:grammar:particles:0005",
              "ja:grammar:particles:0006",
              "ja:grammar:particles:0007",
              "ja:grammar:particles:0008",
            ],
            exerciseType: "fill-blank",
          },
          {
            id: "ja-foundations-sentences",
            title: "Everyday sentences",
            summary: "Arrange complete sentences in the correct order.",
            explanation:
              "Japanese word order places the verb at the end. Arrange each sentence so the particles and verb follow the pattern used in the example.",
            itemIds: [
              "ja:sentence:foundation:0001",
              "ja:sentence:foundation:0002",
              "ja:sentence:foundation:0003",
              "ja:sentence:foundation:0004",
              "ja:sentence:foundation:0005",
              "ja:sentence:foundation:0006",
            ],
            exerciseType: "sentence-ordering",
          },
        ],
      },
      {
        id: "ja-foundations-forms",
        title: "Forms and reading",
        description:
          "Change verb and adjective forms, then read short passages.",
        lessons: [
          {
            id: "ja-foundations-conjugation",
            title: "Core conjugation",
            summary: "Produce polite, plain, past, and te-forms.",
            explanation:
              "Japanese verbs and adjectives change form to show tense, politeness, and connection. Write the requested form for each dictionary word.",
            itemIds: [
              "ja:conjugation:kaku:te",
              "ja:conjugation:hanasu:masu",
              "ja:conjugation:matsu:ta",
              "ja:conjugation:yomu:nai",
              "ja:conjugation:taberu:masu",
              "ja:conjugation:miru:te",
              "ja:conjugation:suru:masu",
              "ja:conjugation:iku:ta",
              "ja:conjugation:takai:te",
              "ja:conjugation:shizuka:present-polite",
            ],
            exerciseType: "writing",
          },
          {
            id: "ja-foundations-reading",
            title: "Reading practice",
            summary:
              "Read four short passages and answer comprehension questions.",
            explanation:
              "Read the passage first, then choose the answer that matches what the text actually says. The furigana shows the reading of each kanji word.",
            itemIds: [
              "ja:reading:foundation:0001",
              "ja:reading:foundation:0002",
              "ja:reading:foundation:0003",
              "ja:reading:foundation:0004",
            ],
            exerciseType: "comprehension",
          },
        ],
      },
    ],
  },
];

/**
 * Every built-in course, in both languages. Views filter by the active
 * language, so one list keeps course validation and the service single-sourced.
 */
export const builtinCourses: readonly Course[] = [
  ...japaneseCourses,
  ...russianCourses,
];
