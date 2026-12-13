import type { ContentCollection, ReadingLearningItem } from "../../types";
import { russianReadingMetadata } from "./meta";

interface ReadingEntry {
  readonly title: string;
  readonly text: string;
  readonly translation: string;
  readonly question: {
    readonly prompt: string;
    readonly choices: readonly string[];
    readonly answerIndex: number;
    readonly explanation: string;
  };
}

const entries: readonly ReadingEntry[] = [
  {
    title: "Моя́ семья́",
    text: "Меня́ зову́т Ива́н. Мне два́дцать лет. Я живу́ в Москве́ с роди́телями. У меня́ есть ста́рший брат и мла́дшая сестра́. Брат рабо́тает врачо́м, а сестра́ у́чится в шко́ле.",
    translation:
      "My name is Ivan. I am twenty years old. I live in Moscow with my parents. I have an older brother and a younger sister. My brother works as a doctor, and my sister studies at school.",
    question: {
      prompt: "Где живёт Ива́н?",
      choices: ["В Москве́", "В Санкт-Петербу́рге", "В дере́вне", "В Ки́еве"],
      answerIndex: 0,
      explanation: "В те́ксте есть «Я живу́ в Москве́».",
    },
  },
  {
    title: "Мой день",
    text: "Я встаю́ в семь часо́в. У́тром я за́втракаю и иду́ на рабо́ту. Рабо́таю с девяти́ до шести́. Ве́чером я у́жинаю до́ма и чита́ю кни́гу. Спать ложу́сь в оди́ннадцать.",
    translation:
      "I get up at seven o'clock. In the morning I have breakfast and go to work. I work from nine to six. In the evening I have dinner at home and read a book. I go to bed at eleven.",
    question: {
      prompt: "Когда́ он встаёт?",
      choices: [
        "В шесть часо́в",
        "В семь часо́в",
        "В во́семь часо́в",
        "В де́вять часо́в",
      ],
      answerIndex: 1,
      explanation: "В те́ксте есть «Я встаю́ в семь часо́в».",
    },
  },
  {
    title: "В магази́не",
    text: "А́нна хо́чет купи́ть пла́тье. В магази́не есть кра́сное пла́тье и си́няя ю́бка. Пла́тье сто́ит две ты́сячи рубле́й. А́нна пла́тит ка́ртой.",
    translation:
      "Anna wants to buy a dress. The shop has a red dress and a blue skirt. The dress costs two thousand rubles. Anna pays by card.",
    question: {
      prompt: "Что хо́чет купи́ть А́нна?",
      choices: ["Ю́бку", "Пла́тье", "Су́мку", "Кни́гу"],
      answerIndex: 1,
      explanation: "Пе́рвое предложе́ние говори́т: «А́нна хо́чет купи́ть пла́тье».",
    },
  },
  {
    title: "В кафе́",
    text: "Мы с дру́гом обе́даем в кафе́. Я зака́зываю суп и чай, а друг — пи́ццу и сок. Обе́д сто́ит во́семьсот рубле́й. Еда́ о́чень вку́сная.",
    translation:
      "My friend and I are having lunch at a cafe. I order soup and tea, and my friend orders pizza and juice. Lunch costs eight hundred rubles. The food is very tasty.",
    question: {
      prompt: "Что зака́зывает друг?",
      choices: ["Суп и чай", "Пи́ццу и сок", "Ры́бу и во́ду", "Ко́фе и торт"],
      answerIndex: 1,
      explanation: "В те́ксте: «друг — пи́ццу и сок».",
    },
  },
  {
    title: "Пого́да",
    text: "Сего́дня хо́лодно и идёт снег. Зимо́й в Москве́ ча́сто хо́лодно. Ле́том тепло́ и со́лнечно. Я люблю́ ле́то, потому́ что мо́жно гуля́ть в па́рке.",
    translation:
      "Today it is cold and it is snowing. In winter it is often cold in Moscow. In summer it is warm and sunny. I love summer because you can walk in the park.",
    question: {
      prompt: "Кака́я пого́да сего́дня?",
      choices: [
        "Тепло́ и со́лнечно",
        "Хо́лодно и идёт снег",
        "Жа́рко и идёт дождь",
        "Ветрено и су́хо",
      ],
      answerIndex: 1,
      explanation: "Пе́рвое предложе́ние: «Сего́дня хо́лодно и идёт снег».",
    },
  },
  {
    title: "Мой го́род",
    text: "Мой го́род небольшо́й, но краси́вый. В це́нтре есть парк, музе́й и теа́тр. Ря́дом с па́рком нахо́дится кафе́. Я ча́сто гуля́ю там с друзья́ми.",
    translation:
      "My city is small but beautiful. In the centre there is a park, a museum, and a theatre. Next to the park there is a cafe. I often walk there with friends.",
    question: {
      prompt: "Что нахо́дится ря́дом с па́рком?",
      choices: ["Музе́й", "Теа́тр", "Кафе́", "Шко́ла"],
      answerIndex: 2,
      explanation: "В те́ксте: «Ря́дом с па́рком нахо́дится кафе́».",
    },
  },
  {
    title: "Путеше́ствие",
    text: "Ле́том я пое́ду в Санкт-Петербу́рг. Я хочу́ посмотре́ть музе́й и погуля́ть по го́роду. Биле́т на по́езд уже́ есть. По́езд ухо́дит в во́семь утра́.",
    translation:
      "In summer I will go to Saint Petersburg. I want to see a museum and walk around the city. I already have a train ticket. The train leaves at eight in the morning.",
    question: {
      prompt: "Куда́ пое́дет а́втор?",
      choices: ["В Москву́", "В Санкт-Петербу́рг", "В дере́вню", "На мо́ре"],
      answerIndex: 1,
      explanation: "В те́ксте: «Ле́том я пое́ду в Санкт-Петербу́рг».",
    },
  },
  {
    title: "Рабо́та",
    text: "Мой брат рабо́тает инжене́ром в большо́й компа́нии. Он начина́ет рабо́ту в де́вять часо́в. У него́ ча́сто быва́ют встре́чи. Домо́й он прихо́дит в семь ве́чера.",
    translation:
      "My brother works as an engineer at a large company. He starts work at nine o'clock. He often has meetings. He comes home at seven in the evening.",
    question: {
      prompt: "Кем рабо́тает брат?",
      choices: ["Врачо́м", "Инжене́ром", "Учи́телем", "Води́телем"],
      answerIndex: 1,
      explanation: "В те́ксте: «Мой брат рабо́тает инжене́ром».",
    },
  },
  {
    title: "Хо́бби",
    text: "В свобо́дное вре́мя я игра́ю на гита́ре и чита́ю кни́ги. Моя́ сестра́ лю́бит рисова́ть. По выхо́дным мы вме́сте гуля́ем в па́рке.",
    translation:
      "In my free time I play the guitar and read books. My sister loves to draw. At weekends we walk together in the park.",
    question: {
      prompt: "Что лю́бит де́лать сестра́?",
      choices: ["Игра́ть на гита́ре", "Чита́ть кни́ги", "Рисова́ть", "Пла́вать"],
      answerIndex: 2,
      explanation: "В те́ксте: «Моя́ сестра́ лю́бит рисова́ть».",
    },
  },
  {
    title: "Здоро́вье",
    text: "Сего́дня Па́вел пло́хо себя́ чу́вствует. У него́ боли́т голова́ и температу́ра. Он не идёт на рабо́ту. Врач говори́т, что ему́ ну́жно отдыха́ть и пить во́ду.",
    translation:
      "Today Pavel feels unwell. He has a headache and a fever. He is not going to work. The doctor says that he needs to rest and drink water.",
    question: {
      prompt: "Что ну́жно Па́влу?",
      choices: ["Рабо́тать", "Отдыха́ть", "Гуля́ть", "Пла́вать"],
      answerIndex: 1,
      explanation: "Врач говори́т: «ему́ ну́жно отдыха́ть и пить во́ду».",
    },
  },
  {
    title: "Ру́сская еда́",
    text: "На за́втрак ру́сские ча́сто едя́т ка́шу и́ли творо́г. На обе́д едя́т суп и хлеб. Борщ — изве́стный ру́сский суп. На у́жин пьют чай с пирого́м.",
    translation:
      "For breakfast Russians often eat porridge or cottage cheese. For lunch they eat soup and bread. Borscht is a famous Russian soup. For dinner they drink tea with pie.",
    question: {
      prompt: "Како́й суп изве́стный?",
      choices: ["Борщ", "Суп с ры́бой", "Грибно́й суп", "Суп с ку́рицей"],
      answerIndex: 0,
      explanation: "В те́ксте: «Борщ — изве́стный ру́сский суп».",
    },
  },
  {
    title: "Пла́ны на ле́то",
    text: "Ле́том я бу́ду отдыха́ть в дере́вне у ба́бушки. Там есть река́ и лес. Я бу́ду пла́вать, гуля́ть и помога́ть ба́бушке. В а́вгусте я верну́сь в го́род.",
    translation:
      "In summer I will rest in the village at my grandmother's. There is a river and a forest there. I will swim, walk, and help my grandmother. In August I will return to the city.",
    question: {
      prompt: "Где бу́дет отдыха́ть а́втор?",
      choices: ["В го́роде", "На мо́ре", "В дере́вне", "В гора́х"],
      answerIndex: 2,
      explanation: "В те́ксте: «Ле́том я бу́ду отдыха́ть в дере́вне».",
    },
  },
];

function readingLevel(index: number): "A1" | "A2" | "B1" {
  if (index < 4) {
    return "A1";
  }
  return index < 8 ? "A2" : "B1";
}

const items: readonly ReadingLearningItem[] = entries.map((entry, index) => {
  return {
    id: `ru:reading:${String(index + 1).padStart(4, "0")}`,
    languageId: "ru",
    type: "reading",
    collectionId: russianReadingMetadata.id,
    tags: ["reading", "comprehension"],
    level: readingLevel(index),
    data: {
      title: entry.title,
      text: entry.text,
      translation: entry.translation,
      question: entry.question,
    },
  };
});

export const russianReadingIds: readonly string[] = items.map(
  (item) => item.id,
);

export const russianReadingCollection: ContentCollection<ReadingLearningItem> =
  {
    ...russianReadingMetadata,
    source: "builtin",
    items,
  };
