import type { ContentCollection, SentenceLearningItem } from "../../types";
import { russianSentencesMetadata } from "./meta";

const groups = [
  {
    id: "greetings",
    entries: [
      { text: "Приве́т!", translation: "Hi!" },
      { text: "Здра́вствуйте!", translation: "Hello! (formal)" },
      { text: "До́брое у́тро!", translation: "Good morning!" },
      { text: "До́брый день!", translation: "Good afternoon!" },
      { text: "До́брый ве́чер!", translation: "Good evening!" },
      { text: "Как дела́?", translation: "How are you?" },
      { text: "Хорошо́, спаси́бо.", translation: "Fine, thank you." },
      { text: "До свида́ния!", translation: "Goodbye!" },
      { text: "Споко́йной но́чи!", translation: "Good night!" },
      { text: "Счастли́вого пути́!", translation: "Safe travels!" },
    ],
  },
  {
    id: "introductions",
    entries: [
      { text: "Как тебя́ зову́т?", translation: "What is your name? (informal)" },
      { text: "Меня́ зову́т А́нна.", translation: "My name is Anna." },
      { text: "О́чень прия́тно!", translation: "Nice to meet you!" },
      { text: "Отку́да вы?", translation: "Where are you from?" },
      { text: "Я из Росси́и.", translation: "I am from Russia." },
      {
        text: "Я говорю́ по-ру́сски немно́го.",
        translation: "I speak a little Russian.",
      },
      {
        text: "Вы говори́те по-англи́йски?",
        translation: "Do you speak English?",
      },
      { text: "Я не понима́ю.", translation: "I do not understand." },
      { text: "Повтори́те, пожа́луйста.", translation: "Please repeat." },
      {
        text: "Говори́те ме́дленнее, пожа́луйста.",
        translation: "Please speak more slowly.",
      },
    ],
  },
  {
    id: "family",
    entries: [
      { text: "У меня́ есть брат.", translation: "I have a brother." },
      { text: "У неё есть сестра́.", translation: "She has a sister." },
      {
        text: "Моя́ ма́ма — учи́тель.",
        translation: "My mother is a teacher.",
        notes: "A dash stands in for the missing present-tense “is”.",
      },
      { text: "Мой па́па — врач.", translation: "My father is a doctor." },
      { text: "Э́то мой друг.", translation: "This is my friend." },
      { text: "На́ша семья́ больша́я.", translation: "Our family is big." },
      { text: "У них есть соба́ка.", translation: "They have a dog." },
      {
        text: "Его́ жена́ рабо́тает в шко́ле.",
        translation: "His wife works at a school.",
      },
      {
        text: "Мои́ роди́тели живу́т в дере́вне.",
        translation: "My parents live in a village.",
      },
      { text: "Э́то моя́ ба́бушка.", translation: "This is my grandmother." },
    ],
  },
  {
    id: "food",
    entries: [
      { text: "Я хочу́ чай.", translation: "I want tea." },
      {
        text: "Да́йте, пожа́луйста, во́ду.",
        translation: "Please give me water.",
      },
      { text: "Я ем хлеб с сы́ром.", translation: "I eat bread with cheese." },
      { text: "Она́ пьёт ко́фе.", translation: "She drinks coffee." },
      { text: "Мы обе́даем в кафе́.", translation: "We have lunch at a cafe." },
      { text: "Э́то о́чень вку́сно.", translation: "This is very tasty." },
      { text: "Я не ем мясо.", translation: "I do not eat meat." },
      {
        text: "На столе́ есть я́блоки.",
        translation: "There are apples on the table.",
      },
      {
        text: "Ско́лько сто́ит суп?",
        translation: "How much does the soup cost?",
      },
      { text: "Счёт, пожа́луйста.", translation: "The bill, please." },
    ],
  },
  {
    id: "city",
    entries: [
      { text: "Где нахо́дится метро́?", translation: "Where is the metro?" },
      { text: "Иди́те пря́мо.", translation: "Go straight." },
      { text: "Поверни́те нале́во.", translation: "Turn left." },
      { text: "Поверни́те напра́во.", translation: "Turn right." },
      { text: "Э́то далеко́?", translation: "Is it far?" },
      { text: "Нет, э́то ря́дом.", translation: "No, it is nearby." },
      { text: "Я иду́ в парк.", translation: "I am going to the park." },
      { text: "Мы е́дем на авто́бусе.", translation: "We are going by bus." },
      { text: "В го́роде есть музе́й.", translation: "The city has a museum." },
      {
        text: "Где мо́жно купи́ть биле́т?",
        translation: "Where can I buy a ticket?",
      },
    ],
  },
  {
    id: "shopping",
    entries: [
      { text: "Ско́лько э́то сто́ит?", translation: "How much does this cost?" },
      { text: "Э́то о́чень дорого́.", translation: "This is very expensive." },
      { text: "У вас есть ски́дка?", translation: "Do you have a discount?" },
      {
        text: "Я хочу́ купи́ть э́ту кни́гу.",
        translation: "I want to buy this book.",
      },
      { text: "Э́тот разме́р ма́ленький.", translation: "This size is small." },
      { text: "Да́йте друго́й разме́р.", translation: "Give me another size." },
      { text: "Я плачу́ ка́ртой.", translation: "I pay by card." },
      { text: "Где ка́сса?", translation: "Where is the checkout?" },
      { text: "Мне ну́жен пода́рок.", translation: "I need a gift." },
      { text: "Спаси́бо, э́то всё.", translation: "Thank you, that is all." },
    ],
  },
  {
    id: "travel",
    entries: [
      {
        text: "Я хочу́ пое́хать в Москву́.",
        translation: "I want to go to Moscow.",
      },
      { text: "Где вокза́л?", translation: "Where is the train station?" },
      {
        text: "Когда́ ухо́дит по́езд?",
        translation: "When does the train leave?",
      },
      { text: "У меня́ есть биле́т.", translation: "I have a ticket." },
      { text: "Я живу́ в гости́нице.", translation: "I live in a hotel." },
      { text: "Э́то моя́ ко́мната.", translation: "This is my room." },
      { text: "Мы е́дем на мо́ре.", translation: "We are going to the sea." },
      {
        text: "Я хочу́ посмотре́ть го́род.",
        translation: "I want to see the city.",
      },
      {
        text: "Ско́лько сто́ит экску́рсия?",
        translation: "How much is the excursion?",
      },
      {
        text: "Мой чемода́н о́чень тяжёлый.",
        translation: "My suitcase is very heavy.",
      },
    ],
  },
  {
    id: "routine",
    entries: [
      { text: "Я встаю́ в семь часо́в.", translation: "I get up at seven." },
      {
        text: "Я умыва́юсь и одева́юсь.",
        translation: "I wash and get dressed.",
      },
      { text: "Я за́втракаю до́ма.", translation: "I have breakfast at home." },
      {
        text: "Пото́м я иду́ на рабо́ту.",
        translation: "Then I go to work.",
      },
      {
        text: "Я рабо́таю с девяти́ до пяти́.",
        translation: "I work from nine to five.",
      },
      { text: "Ве́чером я отдыха́ю.", translation: "In the evening I rest." },
      {
        text: "Я чита́ю кни́гу пе́ред сном.",
        translation: "I read a book before sleep.",
      },
      {
        text: "Обы́чно я ложу́сь в оди́ннадцать.",
        translation: "I usually go to bed at eleven.",
      },
      {
        text: "В суббо́ту я гуля́ю в па́рке.",
        translation: "On Saturday I walk in the park.",
      },
      {
        text: "В воскресе́нье мы отдыха́ем.",
        translation: "On Sunday we rest.",
      },
    ],
  },
  {
    id: "work-study",
    entries: [
      {
        text: "Я учу́сь в университе́те.",
        translation: "I study at university.",
      },
      { text: "Э́то мой университе́т.", translation: "This is my university." },
      { text: "У нас есть экза́мен.", translation: "We have an exam." },
      {
        text: "Я де́лаю дома́шнее зада́ние.",
        translation: "I do homework.",
      },
      { text: "Э́то мой о́фис.", translation: "This is my office." },
      { text: "У меня́ есть встре́ча.", translation: "I have a meeting." },
      {
        text: "Мой нача́льник о́чень до́брый.",
        translation: "My boss is very kind.",
      },
      {
        text: "Я рабо́таю инжене́ром.",
        translation: "I work as an engineer.",
      },
      {
        text: "Где нахо́дится ва́ша компа́ния?",
        translation: "Where is your company?",
      },
      {
        text: "Мне ну́жно зако́нчить прое́кт.",
        translation: "I need to finish the project.",
      },
    ],
  },
  {
    id: "health",
    entries: [
      { text: "У меня́ болит голова́.", translation: "My head hurts." },
      {
        text: "Я пло́хо себя́ чу́вствую.",
        translation: "I feel unwell.",
      },
      { text: "Мне ну́жно к врачу́.", translation: "I need to see a doctor." },
      {
        text: "Где нахо́дится апте́ка?",
        translation: "Where is the pharmacy?",
      },
      { text: "У меня́ температу́ра.", translation: "I have a fever." },
      {
        text: "Я хочу́ купи́ть лека́рство.",
        translation: "I want to buy medicine.",
      },
      { text: "Он бо́лен.", translation: "He is ill." },
      {
        text: "Она́ хорошо́ себя́ чу́вствует.",
        translation: "She feels well.",
      },
      { text: "Я не могу́ спать.", translation: "I cannot sleep." },
      { text: "Отдохни́те немно́го.", translation: "Rest a little." },
    ],
  },
  {
    id: "weather",
    entries: [
      {
        text: "Сего́дня хоро́шая пого́да.",
        translation: "The weather is good today.",
      },
      { text: "На у́лице хо́лодно.", translation: "It is cold outside." },
      { text: "Идёт дождь.", translation: "It is raining." },
      { text: "Зимо́й идёт снег.", translation: "In winter it snows." },
      { text: "Ле́том о́чень жа́рко.", translation: "In summer it is very hot." },
      { text: "Я люблю́ о́сень.", translation: "I love autumn." },
      {
        text: "Весно́й цвету́т цветы́.",
        translation: "In spring flowers bloom.",
      },
      { text: "Сего́дня со́лнечно.", translation: "It is sunny today." },
      { text: "Бу́дет дождь.", translation: "It will rain." },
      { text: "Я не люблю́ ве́тер.", translation: "I do not like wind." },
    ],
  },
  {
    id: "past-future",
    entries: [
      { text: "Вчера́ я была́ до́ма.", translation: "Yesterday I was at home." },
      { text: "Мы смотре́ли фильм.", translation: "We watched a film." },
      { text: "Он рабо́тал вчера́.", translation: "He worked yesterday." },
      {
        text: "Я не пошёл на рабо́ту.",
        translation: "I did not go to work.",
      },
      {
        text: "За́втра я бу́ду рабо́тать.",
        translation: "Tomorrow I will work.",
      },
      {
        text: "Мы пое́дем в дере́вню.",
        translation: "We will go to the village.",
      },
      {
        text: "Я бу́ду до́ма ве́чером.",
        translation: "I will be at home in the evening.",
      },
      { text: "Она́ прие́дет за́втра.", translation: "She will arrive tomorrow." },
      {
        text: "Что ты де́лал вчера́?",
        translation: "What did you do yesterday?",
      },
      {
        text: "Что ты бу́дешь де́лать за́втра?",
        translation: "What will you do tomorrow?",
      },
    ],
  },
] as const;

type RussianSentenceGroupId = (typeof groups)[number]["id"];

/**
 * Blanks the last word and keeps trailing punctuation outside the answer, so
 * a learner never has to type a full stop or question mark.
 */
function blankOf(text: string): { text: string; answer: string } {
  const match = text.match(/([^\s.!?…]+)([.!?…]*)$/u);
  if (match === null || match.index === undefined) {
    throw new Error(`Cannot build a blank for sentence "${text}".`);
  }
  const answer = match[1] ?? "";
  const punctuation = match[2] ?? "";
  return {
    text: `${text.slice(0, match.index)}___${punctuation}`,
    answer,
  };
}

const SENTENCE_LEVELS = {
  greetings: "A1",
  introductions: "A1",
  family: "A1",
  food: "A1",
  city: "A1",
  weather: "A1",
  shopping: "A2",
  travel: "A2",
  routine: "A2",
  "work-study": "A2",
  health: "A2",
  "past-future": "A2",
} as const satisfies Readonly<Record<RussianSentenceGroupId, "A1" | "A2">>;

const items: readonly SentenceLearningItem[] = groups.flatMap((group) =>
  group.entries.map((entry, index) => {
    return {
      id: `ru:sentence:${group.id}:${String(index + 1).padStart(4, "0")}`,
      languageId: "ru",
      type: "sentence",
      collectionId: russianSentencesMetadata.id,
      tags: ["sentence", group.id],
      level: SENTENCE_LEVELS[group.id],
      data: {
        text: entry.text,
        translation: entry.translation,
        ...("notes" in entry ? { notes: entry.notes } : {}),
        blank: blankOf(entry.text),
      },
    } satisfies SentenceLearningItem;
  }),
);

const groupRanges = new Map<string, readonly string[]>();
let offset = 0;
for (const group of groups) {
  groupRanges.set(
    group.id,
    items.slice(offset, offset + group.entries.length).map((item) => item.id),
  );
  offset += group.entries.length;
}

/** Stable sentence IDs for one theme, used by course definitions. */
export function russianSentenceIds(
  group: RussianSentenceGroupId,
): readonly string[] {
  const ids = groupRanges.get(group);
  if (ids === undefined) {
    throw new Error(`Unknown Russian sentence group "${group}".`);
  }
  return ids;
}

export const russianSentencesCollection: ContentCollection<SentenceLearningItem> =
  {
    ...russianSentencesMetadata,
    source: "builtin",
    items,
  };
