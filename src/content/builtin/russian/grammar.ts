import type { ContentCollection, GrammarLearningItem } from "../../types";
import { russianGrammarMetadata } from "./meta";

interface GrammarEntry {
  readonly slug: string;
  readonly pattern: string;
  readonly meaning: string;
  readonly explanation: string;
  readonly examples: readonly {
    readonly text: string;
    readonly translation: string;
  }[];
  readonly cloze: { readonly text: string; readonly answer: string };
  readonly comparison?: string;
}

const entries = [
  {
    slug: "gender-masculine",
    pattern: "consonant / -й = masculine",
    meaning: "Masculine nouns",
    explanation:
      "Most nouns ending in a consonant or -й are masculine. Pronouns and past-tense verbs use он and the -л form with no extra ending.",
    examples: [
      { text: "Это мой брат.", translation: "This is my brother." },
      { text: "Где ваш па́спорт?", translation: "Where is your passport?" },
    ],
    cloze: { text: "Это мой ___.", answer: "брат" },
  },
  {
    slug: "gender-feminine",
    pattern: "-а / -я = feminine",
    meaning: "Feminine nouns",
    explanation:
      "Most nouns ending in -а or -я are feminine; some ending in -ь are too. They take она and the past-tense ending -ла.",
    examples: [
      { text: "Это моя́ сестра́.", translation: "This is my sister." },
      { text: "Кни́га на столе́.", translation: "The book is on the table." },
    ],
    cloze: { text: "Это моя́ ___.", answer: "сестра́" },
  },
  {
    slug: "gender-neuter",
    pattern: "-о / -е = neuter",
    meaning: "Neuter nouns",
    explanation:
      "Nouns ending in -о or -е are neuter. They take оно and the past-tense ending -ло.",
    examples: [
      { text: "Это моё окно́.", translation: "This is my window." },
      {
        text: "Мо́ре сего́дня споко́йное.",
        translation: "The sea is calm today.",
      },
    ],
    cloze: { text: "Это моё ___.", answer: "окно́" },
  },
  {
    slug: "plural-nouns",
    pattern: "noun + -ы / -и / -а / -я",
    meaning: "Plural nouns",
    explanation:
      "Masculine and feminine nouns usually add -ы or -и in the plural; neuter nouns take -а or -я. Spelling rules decide between ы and и after к, г, х, ж, ш, щ, ч.",
    examples: [
      { text: "Э́то кни́ги.", translation: "These are books." },
      {
        text: "В ко́мнате два сту́ла.",
        translation: "There are two chairs in the room.",
      },
    ],
    cloze: { text: "Э́то ___.", answer: "кни́ги" },
  },
  {
    slug: "personal-pronouns",
    pattern: "я, ты, он, она́, оно́, мы, вы, они́",
    meaning: "Personal pronouns",
    explanation:
      "Russian verbs change with the pronoun, so the pronoun is often omitted. The ending alone usually shows the person.",
    examples: [
      { text: "Я чита́ю.", translation: "I am reading." },
      { text: "Они́ живут в Москве́.", translation: "They live in Moscow." },
    ],
    cloze: { text: "Я ___ кни́гу.", answer: "чита́ю" },
  },
  {
    slug: "possessive-pronouns",
    pattern: "мой / моя́ / моё / мои́",
    meaning: "Possessive pronouns",
    explanation:
      "Possessives agree with the noun they describe, not with the owner. Use мой, моя́, моё, мои́ for one owner and наш, на́ша, на́ше, на́ши for we.",
    examples: [
      { text: "Мой брат до́ма.", translation: "My brother is at home." },
      { text: "На́ша ма́ма рабо́тает.", translation: "Our mother works." },
    ],
    cloze: { text: "___ сестра́ до́ма.", answer: "моя́" },
  },
  {
    slug: "adjective-agreement",
    pattern: "adjective + noun agreement",
    meaning: "Adjectives agree with nouns",
    explanation:
      "An adjective copies the gender, number, and case of its noun: но́вый дом, но́вая кни́га, но́вое окно́, но́вые кни́ги.",
    examples: [
      { text: "Э́то но́вый дом.", translation: "This is a new house." },
      { text: "Э́то но́вая кни́га.", translation: "This is a new book." },
    ],
    cloze: { text: "Но́вая ___ интере́сная.", answer: "кни́га" },
  },
  {
    slug: "negation",
    pattern: "не + verb",
    meaning: "Negation with не",
    explanation:
      "Put не immediately before the verb or word being negated. Russian has no separate word for “do” in a negative sentence.",
    examples: [
      { text: "Я не зна́ю.", translation: "I do not know." },
      {
        text: "Он не рабо́тает сего́дня.",
        translation: "He is not working today.",
      },
    ],
    cloze: { text: "Я ___ зна́ю.", answer: "не" },
  },
  {
    slug: "yes-no-questions",
    pattern: "statement + rising intonation",
    meaning: "Yes/no questions",
    explanation:
      "A statement becomes a yes/no question by raising the intonation. The word order can stay the same.",
    examples: [
      { text: "Ты студе́нт?", translation: "Are you a student?" },
      {
        text: "Вы говори́те по-ру́сски?",
        translation: "Do you speak Russian?",
      },
    ],
    cloze: { text: "Ты ___ в Москве́?", answer: "живёшь" },
  },
  {
    slug: "question-words",
    pattern: "кто, что, где, когда́, почему́, как, ско́лько",
    meaning: "Question words",
    explanation:
      "The question word normally comes first. Кто asks about a person, что about a thing, где about a place, and когда́ about time.",
    examples: [
      { text: "Где ты живёшь?", translation: "Where do you live?" },
      { text: "Ско́лько тебе́ лет?", translation: "How old are you?" },
    ],
    cloze: { text: "___ ты живёшь?", answer: "где" },
  },
  {
    slug: "word-order",
    pattern: "subject + verb + object",
    meaning: "Flexible word order",
    explanation:
      "Russian word order is flexible because case endings show the roles. New or important information usually comes last, and a question word comes first.",
    examples: [
      {
        text: "Сего́дня я рабо́таю до́ма.",
        translation: "Today I am working at home.",
      },
      { text: "Что ты чита́ешь?", translation: "What are you reading?" },
    ],
    cloze: { text: "Что ты ___?", answer: "чита́ешь" },
  },
  {
    slug: "ty-vy",
    pattern: "ты / вы",
    meaning: "Informal and polite “you”",
    explanation:
      "Use ты with friends, family, and children. Use вы with strangers, older people, and in formal situations. Вы also means plural “you”.",
    examples: [
      { text: "Как тебя́ зову́т?", translation: "What is your name? (informal)" },
      { text: "Как вас зову́т?", translation: "What is your name? (polite)" },
    ],
    cloze: { text: "Как ___ зову́т?", answer: "вас" },
    comparison: "The verb also changes: ты говори́шь, вы говори́те.",
  },
  {
    slug: "u-menya-est",
    pattern: "у + genitive + есть",
    meaning: "To have",
    explanation:
      "Russian expresses possession with у меня́ есть, у тебя́ есть, and so on: literally “by me there is”. The person is in the genitive case.",
    examples: [
      { text: "У меня́ есть брат.", translation: "I have a brother." },
      { text: "У неё есть соба́ка.", translation: "She has a dog." },
    ],
    cloze: { text: "У меня́ ___ сестра́.", answer: "есть" },
  },
  {
    slug: "est-there-is",
    pattern: "есть = there is / there are",
    meaning: "Existence with есть",
    explanation:
      "Есть states that something exists or is present. In the past use был, была́, бы́ло, бы́ли; in the future use бу́дет or бу́дут.",
    examples: [
      { text: "В го́роде есть метро́.", translation: "The city has a metro." },
      {
        text: "На столе́ есть хлеб.",
        translation: "There is bread on the table.",
      },
    ],
    cloze: { text: "В го́роде ___ метро́.", answer: "есть" },
  },
  {
    slug: "present-first",
    pattern: "-ю / -ешь / -ет / -ем / -ете / -ют",
    meaning: "First-conjugation present",
    explanation:
      "Most verbs in -ать and -ять belong to the first conjugation: чита́ю, чита́ешь, чита́ет, чита́ем, чита́ете, чита́ют.",
    examples: [
      { text: "Я чита́ю.", translation: "I read." },
      { text: "Ты чита́ешь.", translation: "You read." },
      { text: "Он чита́ет.", translation: "He reads." },
    ],
    cloze: { text: "Ты ___ кни́гу.", answer: "чита́ешь" },
  },
  {
    slug: "present-second",
    pattern: "-ю / -ишь / -ит / -им / -ите / -ят",
    meaning: "Second-conjugation present",
    explanation:
      "Verbs in -ить, and a few exceptions, take the second-conjugation endings: говорю́, говори́шь, говори́т, говори́м, говори́те, говоря́т.",
    examples: [
      { text: "Я говорю́ по-ру́сски.", translation: "I speak Russian." },
      { text: "Он говори́т бы́стро.", translation: "He speaks quickly." },
    ],
    cloze: { text: "Он ___ по-ру́сски.", answer: "говори́т" },
  },
  {
    slug: "past-tense",
    pattern: "infinitive stem + -л / -ла / -ло / -ли",
    meaning: "Past tense",
    explanation:
      "The past tense agrees with the subject in gender and number: чита́л, чита́ла, чита́ло, чита́ли. The person is not marked.",
    examples: [
      { text: "Вчера́ я чита́л.", translation: "Yesterday I read." },
      { text: "Она́ чита́ла кни́гу.", translation: "She read a book." },
      { text: "Они́ чита́ли.", translation: "They read." },
    ],
    cloze: { text: "Вчера́ она́ ___ кни́гу.", answer: "чита́ла" },
  },
  {
    slug: "future-budu",
    pattern: "бу́ду / бу́дешь / бу́дет + infinitive",
    meaning: "Future with бу́ду",
    explanation:
      "For imperfective verbs, form the future with a form of быть plus the infinitive: я бу́ду рабо́тать, ты бу́дешь рабо́тать.",
    examples: [
      {
        text: "За́втра я бу́ду рабо́тать.",
        translation: "Tomorrow I will work.",
      },
      { text: "Мы бу́дем до́ма.", translation: "We will be at home." },
    ],
    cloze: { text: "За́втра я ___ рабо́тать.", answer: "бу́ду" },
  },
  {
    slug: "aspect",
    pattern: "imperfective / perfective pairs",
    meaning: "Verb aspect",
    explanation:
      "Imperfective verbs describe a process, a habit, or repeated action. Perfective verbs describe one completed result. Compare чита́ть (to read) and прочита́ть (to finish reading).",
    examples: [
      { text: "Я чита́л кни́гу.", translation: "I was reading a book." },
      {
        text: "Я прочита́л кни́гу.",
        translation: "I read the book (to the end).",
      },
    ],
    cloze: { text: "Я ___ кни́гу вчера́.", answer: "прочита́л" },
    comparison: "Only imperfective verbs form a буду + infinitive future.",
  },
  {
    slug: "reflexive",
    pattern: "verb + -ся / -сь",
    meaning: "Reflexive verbs",
    explanation:
      "The suffix -ся (or -сь after a vowel) shows that the action returns to the subject: умыва́ться, одева́ться, учи́ться.",
    examples: [
      { text: "Я умыва́юсь.", translation: "I wash myself." },
      { text: "Он одева́ется.", translation: "He gets dressed." },
    ],
    cloze: { text: "Он ___.", answer: "одева́ется" },
  },
  {
    slug: "imperative",
    pattern: "verb stem + -й / -и / -йте / -ите",
    meaning: "Imperative",
    explanation:
      "Use the imperative for requests and instructions. Add -те for the polite or plural form: чита́й, чита́йте, говори́, говори́те.",
    examples: [
      { text: "Чита́й!", translation: "Read!" },
      {
        text: "Говори́те ме́дленнее, пожа́луйста!",
        translation: "Please speak more slowly!",
      },
    ],
    cloze: { text: "___ ме́дленнее, пожа́луйста!", answer: "говори́те" },
  },
  {
    slug: "mozhno",
    pattern: "мо́жно + infinitive",
    meaning: "May / it is allowed",
    explanation:
      "Мо́жно asks for or gives permission. Add не for prohibition: здесь нельзя́ кури́ть (smoking is not allowed here).",
    examples: [
      { text: "Мо́жно войти́?", translation: "May I come in?" },
      {
        text: "Здесь мо́жно фотографи́ровать.",
        translation: "You may take photos here.",
      },
    ],
    cloze: { text: "___ войти́?", answer: "мо́жно" },
  },
  {
    slug: "nuzhno",
    pattern: "dative + ну́жно + infinitive",
    meaning: "Need to",
    explanation:
      "Ну́жно takes a dative person: мне ну́жно, тебе́ ну́жно, ему́ ну́жно. The infinitive states what is needed.",
    examples: [
      { text: "Мне ну́жно рабо́тать.", translation: "I need to work." },
      { text: "Тебе́ ну́жно отдохну́ть.", translation: "You need to rest." },
    ],
    cloze: { text: "Мне ___ рабо́тать.", answer: "ну́жно" },
    comparison: "Мо́жно asks permission; ну́жно states necessity.",
  },
  {
    slug: "motion-idti-ehat",
    pattern: "идти́ / е́хать",
    meaning: "Going on foot or by vehicle",
    explanation:
      "Use идти́ for going on foot and е́хать for going by vehicle, in one direction now. The multidirectional pairs are ходи́ть and е́здить.",
    examples: [
      { text: "Я иду́ в шко́лу.", translation: "I am walking to school." },
      {
        text: "Мы е́дем в Москву́.",
        translation: "We are travelling to Moscow.",
      },
    ],
    cloze: { text: "Мы ___ в Москву́ на по́езде.", answer: "е́дем" },
  },
  {
    slug: "accusative-inanimate",
    pattern: "accusative: feminine -у / -ю",
    meaning: "Accusative: direct object",
    explanation:
      "The accusative marks the direct object. Feminine nouns change -а to -у and -я to -ю. Inanimate masculine and neuter nouns look like the nominative.",
    examples: [
      { text: "Я чита́ю кни́гу.", translation: "I am reading a book." },
      { text: "Он ви́дит дом.", translation: "He sees the house." },
    ],
    cloze: { text: "Я чита́ю ___.", answer: "кни́гу" },
  },
  {
    slug: "accusative-animate",
    pattern: "accusative: animate masculine -а / -я",
    meaning: "Accusative: people and animals",
    explanation:
      "Animate masculine nouns take the genitive form in the accusative: брат becomes бра́та, студе́нт becomes студе́нта. Feminine animate nouns still take -у.",
    examples: [
      { text: "Я ви́жу бра́та.", translation: "I see my brother." },
      {
        text: "Она́ зна́ет э́того студе́нта.",
        translation: "She knows this student.",
      },
    ],
    cloze: { text: "Я ви́жу ___.", answer: "бра́та" },
  },
  {
    slug: "genitive-singular",
    pattern: "genitive: -а / -я, -ы / -и",
    meaning: "Genitive: of / possession",
    explanation:
      "The genitive expresses possession and follows у, без, из, от, and нет. Masculine and neuter add -а or -я; feminine changes -а to -ы and -я to -и.",
    examples: [
      { text: "Э́то дом бра́та.", translation: "This is my brother's house." },
      { text: "У меня́ нет вре́мени.", translation: "I have no time." },
    ],
    cloze: { text: "Э́то дом ___.", answer: "бра́та" },
  },
  {
    slug: "genitive-negation",
    pattern: "нет + genitive",
    meaning: "There is no…",
    explanation:
      "Нет denies existence or possession and takes the genitive: нет де́нег, нет вре́мени, нет метро́.",
    examples: [
      { text: "У меня́ нет де́нег.", translation: "I have no money." },
      { text: "В го́роде нет метро́.", translation: "The city has no metro." },
    ],
    cloze: { text: "У меня́ нет ___.", answer: "де́нег" },
  },
  {
    slug: "dative-singular",
    pattern: "dative: -у / -ю, -е / -и",
    meaning: "Dative: to / for someone",
    explanation:
      "The dative marks the receiver or the person affected. Masculine adds -у or -ю; feminine changes -а to -е and -я to -и. It follows к, по, and помога́ть.",
    examples: [
      { text: "Я звоню́ дру́гу.", translation: "I am calling a friend." },
      { text: "Он помога́ет ма́ме.", translation: "He helps his mother." },
    ],
    cloze: { text: "Я звоню́ ___.", answer: "дру́гу" },
  },
  {
    slug: "instrumental-singular",
    pattern: "instrumental: -ом / -ем, -ой / -ей",
    meaning: "Instrumental: with / by means of",
    explanation:
      "The instrumental marks the tool or companion. It follows с (with) and verbs such as говори́ть с, писа́ть, and горди́ться.",
    examples: [
      { text: "Я пишу́ ру́чкой.", translation: "I write with a pen." },
      { text: "Он говори́т с дру́гом.", translation: "He talks with a friend." },
    ],
    cloze: { text: "Я пишу́ ___.", answer: "ру́чкой" },
  },
  {
    slug: "prepositional-singular",
    pattern: "prepositional: -е / -и",
    meaning: "Prepositional: location and topic",
    explanation:
      "The prepositional is used only after a preposition, mainly в, на, and о. It marks where something is or what is being discussed: в Москве́, на столе́, о кни́ге.",
    examples: [
      { text: "Я живу́ в Москве́.", translation: "I live in Moscow." },
      { text: "Кни́га на столе́.", translation: "The book is on the table." },
    ],
    cloze: { text: "Я живу́ в ___.", answer: "Москве́" },
  },
  {
    slug: "preposition-v",
    pattern: "в + accusative (direction) / в + prepositional (place)",
    meaning: "In, into",
    explanation:
      "В with the accusative means “into” and answers куда́. В with the prepositional means “inside” and answers где.",
    examples: [
      { text: "Я иду́ в шко́лу.", translation: "I am going to school." },
      { text: "Я в шко́ле.", translation: "I am at school." },
    ],
    cloze: { text: "Я иду́ в ___.", answer: "шко́лу" },
  },
  {
    slug: "preposition-na",
    pattern: "на + accusative / prepositional",
    meaning: "On, at, to",
    explanation:
      "На marks a surface or an open place and also many events: на столе́, на рабо́те, на у́лице, на конце́рт. The case shows direction or location.",
    examples: [
      { text: "Кни́га на столе́.", translation: "The book is on the table." },
      { text: "Я иду́ на рабо́ту.", translation: "I am going to work." },
    ],
    cloze: { text: "Кни́га ___ столе́.", answer: "на" },
  },
  {
    slug: "preposition-s",
    pattern: "с + instrumental",
    meaning: "With",
    explanation:
      "С means “with” and takes the instrumental: с дру́гом, с молоко́м, с удово́льствием. Without a companion, с + genitive means “from”.",
    examples: [
      { text: "Я пью чай с молоко́м.", translation: "I drink tea with milk." },
      {
        text: "Я говорю́ с дру́гом.",
        translation: "I am talking with a friend.",
      },
    ],
    cloze: { text: "Я пью чай с ___.", answer: "молоко́м" },
  },
  {
    slug: "preposition-iz",
    pattern: "из / от + genitive",
    meaning: "From",
    explanation:
      "Из means “from inside” a place or “from” a country. От means “from” a person or a point of origin.",
    examples: [
      { text: "Я из Росси́и.", translation: "I am from Russia." },
      { text: "Э́то пода́рок от ма́мы.", translation: "This is a gift from mum." },
    ],
    cloze: { text: "Я из ___.", answer: "Росси́и" },
  },
  {
    slug: "time-expressions",
    pattern: "в + accusative for clock time",
    meaning: "Telling time",
    explanation:
      "Clock time uses в + accusative: в три часа́, в семь часо́в. Months use в + prepositional: в январе́.",
    examples: [
      {
        text: "Я встаю́ в семь часо́в.",
        translation: "I get up at seven o'clock.",
      },
      { text: "Э́то бы́ло в январе́.", translation: "It was in January." },
    ],
    cloze: { text: "Я встаю́ в семь ___.", answer: "часо́в" },
  },
  {
    slug: "dates-ordinals",
    pattern: "ordinal + genitive month",
    meaning: "Dates",
    explanation:
      "Dates use a neuter ordinal for the day and the genitive month: пе́рвое января́, второ́го ма́я, три́дцать пе́рвого декабря́.",
    examples: [
      {
        text: "Сего́дня пе́рвое января́.",
        translation: "Today is the first of January.",
      },
      {
        text: "Мой день рожде́ния второ́го ма́я.",
        translation: "My birthday is on the second of May.",
      },
    ],
    cloze: { text: "Сего́дня ___ января́.", answer: "пе́рвое" },
  },
  {
    slug: "comparatives",
    pattern: "adjective + -ее / -ше, or бо́льше",
    meaning: "Comparatives",
    explanation:
      "Form comparatives with -ее or -ше: интере́снее, деше́вле, лу́чше. Use бо́льше with a noun to compare amounts.",
    examples: [
      { text: "Э́тот дом бо́льше.", translation: "This house is bigger." },
      {
        text: "Э́та кни́га интере́снее.",
        translation: "This book is more interesting.",
      },
    ],
    cloze: { text: "Э́та кни́га ___.", answer: "интере́снее" },
  },
  {
    slug: "conjunctions",
    pattern: "и / а / но",
    meaning: "And, but, while",
    explanation:
      "И adds information, но contrasts it, and а contrasts two facts or answers a negative statement.",
    examples: [
      { text: "Я чита́ю и пишу́.", translation: "I read and write." },
      {
        text: "Дом ма́ленький, но ую́тный.",
        translation: "The house is small but cosy.",
      },
      {
        text: "Я чита́ю, а он смо́трит телеви́зор.",
        translation: "I am reading while he watches TV.",
      },
    ],
    cloze: { text: "Дом ма́ленький, ___ ую́тный.", answer: "но" },
  },
  {
    slug: "because",
    pattern: "потому́ что / поэ́тому",
    meaning: "Because / therefore",
    explanation:
      "Потому́ что introduces a reason. Поэ́тому introduces a result: the reason comes first, then поэ́тому.",
    examples: [
      {
        text: "Я не пришёл, потому́ что заболе́л.",
        translation: "I did not come because I was ill.",
      },
      {
        text: "Бы́ло по́здно, поэ́тому мы ушли́.",
        translation: "It was late, so we left.",
      },
    ],
    cloze: { text: "Я не пришёл, ___ заболе́л.", answer: "потому́ что" },
  },
  {
    slug: "relative-kotory",
    pattern: "кото́рый agrees with its noun",
    meaning: "Relative clauses with кото́рый",
    explanation:
      "Кото́рый means “which” or “who” and agrees in gender and number with the noun it describes. Its case comes from its role in the relative clause.",
    examples: [
      {
        text: "Э́то дом, кото́рый я купи́л.",
        translation: "This is the house that I bought.",
      },
      {
        text: "Э́то кни́га, кото́рую я чита́ю.",
        translation: "This is the book that I am reading.",
      },
    ],
    cloze: { text: "Э́то кни́га, ___ я чита́ю.", answer: "кото́рую" },
  },
  {
    slug: "conditional-by",
    pattern: "бы + past tense",
    meaning: "Conditional and wishing",
    explanation:
      "Add бы to a past-tense verb for a hypothetical or a wish. In an if-sentence, both clauses usually take бы: е́сли бы…, я бы….",
    examples: [
      {
        text: "Я бы пошёл, е́сли бы у меня́ бы́ло вре́мя.",
        translation: "I would go if I had time.",
      },
      { text: "Я хоте́л бы ча́ю.", translation: "I would like some tea." },
    ],
    cloze: { text: "Я ___ пошёл.", answer: "бы" },
  },
  {
    slug: "infinitive-constructions",
    pattern: "хоте́ть / мочь / ну́жно + infinitive",
    meaning: "Infinitive after modal words",
    explanation:
      "Words such as хочу́, могу́, ну́жно, and мо́жно take a plain infinitive: я хочу́ говори́ть, он мо́жет помо́чь.",
    examples: [
      { text: "Я хочу́ учи́ться.", translation: "I want to study." },
      { text: "Он мо́жет помо́чь.", translation: "He can help." },
    ],
    cloze: { text: "Я хочу́ ___ по-ру́сски.", answer: "говори́ть" },
  },
  {
    slug: "numbers-gender",
    pattern: "оди́н / одна́ / одно́, два / две",
    meaning: "Numbers agree with nouns",
    explanation:
      "Оди́н agrees with its noun: оди́н дом, одна́ кни́га, одно́ окно́. Два is used with masculine and neuter nouns, две with feminine nouns.",
    examples: [
      {
        text: "Оди́н дом, одна́ кни́га, одно́ окно́.",
        translation: "One house, one book, one window.",
      },
      { text: "Два сту́ла, две кни́ги.", translation: "Two chairs, two books." },
    ],
    cloze: { text: "___ кни́ги на столе́.", answer: "две" },
  },
  {
    slug: "polite-requests",
    pattern: "imperative + пожа́луйста, or не могли́ бы вы…",
    meaning: "Polite requests",
    explanation:
      "Add пожа́луйста to an imperative for a polite request. For extra politeness use не могли́ бы вы + infinitive.",
    examples: [
      {
        text: "Да́йте, пожа́луйста, во́ду.",
        translation: "Please give me some water.",
      },
      { text: "Не могли́ бы вы помо́чь?", translation: "Could you help?" },
    ],
    cloze: { text: "Да́йте, ___, во́ду.", answer: "пожа́луйста" },
  },
] as const satisfies readonly GrammarEntry[];

type GrammarSlug = (typeof entries)[number]["slug"];

/**
 * CEFR placement for each grammar point, used for filtering only. Keying the
 * map by slug makes a renamed or added point a compile error rather than a
 * silent A2 label.
 */
const GRAMMAR_LEVELS = {
  "gender-masculine": "A1",
  "gender-feminine": "A1",
  "gender-neuter": "A1",
  "plural-nouns": "A1",
  "personal-pronouns": "A1",
  "possessive-pronouns": "A1",
  "adjective-agreement": "A1",
  negation: "A1",
  "yes-no-questions": "A1",
  "question-words": "A1",
  "word-order": "A1",
  "ty-vy": "A1",
  "u-menya-est": "A1",
  "est-there-is": "A1",
  "present-first": "A1",
  "present-second": "A1",
  imperative: "A1",
  mozhno: "A1",
  nuzhno: "A1",
  "infinitive-constructions": "A1",
  "numbers-gender": "A1",
  "polite-requests": "A1",
  "past-tense": "A2",
  "future-budu": "A2",
  reflexive: "A2",
  "motion-idti-ehat": "A2",
  "accusative-inanimate": "A2",
  "accusative-animate": "A2",
  "genitive-singular": "A2",
  "genitive-negation": "A2",
  "dative-singular": "A2",
  "instrumental-singular": "A2",
  "prepositional-singular": "A2",
  "preposition-v": "A2",
  "preposition-na": "A2",
  "preposition-s": "A2",
  "preposition-iz": "A2",
  "time-expressions": "A2",
  "dates-ordinals": "A2",
  aspect: "B1",
  comparatives: "B1",
  conjunctions: "B1",
  because: "B1",
  "relative-kotory": "B1",
  "conditional-by": "B1",
} as const satisfies Readonly<Record<GrammarSlug, "A1" | "A2" | "B1">>;

/** Literal inference keeps `comparison` optional on only the entries that set it. */
function comparisonOf(entry: (typeof entries)[number]): string | undefined {
  return "comparison" in entry ? entry.comparison : undefined;
}

const items: readonly GrammarLearningItem[] = entries.map((entry) => {
  const comparison = comparisonOf(entry);
  return {
    id: `ru:grammar:${entry.slug}`,
    languageId: "ru",
    type: "grammar",
    collectionId: russianGrammarMetadata.id,
    tags: ["grammar", "foundation"],
    level: GRAMMAR_LEVELS[entry.slug],
    data: {
      pattern: entry.pattern,
      meaning: entry.meaning,
      explanation: entry.explanation,
      examples: entry.examples.map((example) => ({
        text: example.text,
        translation: example.translation,
      })),
      cloze: entry.cloze,
      ...(comparison === undefined ? {} : { comparison }),
    },
  };
});

export const russianGrammarCollection: ContentCollection<GrammarLearningItem> =
  {
    ...russianGrammarMetadata,
    source: "builtin",
    items,
  };
