import type { ContentCollection, ReadingLearningItem } from "../types";
import { foundationReadingMetadata } from "./sentences.meta";

interface ReadingEntry {
  readonly title: string;
  readonly text: string;
  readonly reading: string;
  readonly furigana: string;
  readonly translation: string;
  readonly level?: "beginner" | "intermediate";
  readonly question: {
    readonly prompt: string;
    readonly choices: readonly string[];
    readonly answerIndex: number;
    readonly explanation: string;
  };
}

const entries: readonly ReadingEntry[] = [
  {
    title: "田中さんの一日",
    text: "田中さんは毎朝七時に起きます。朝ごはんを食べて、電車で会社へ行きます。会社は九時に始まります。",
    reading:
      "たなかさんはまいあさしちじにおきます。あさごはんをたべて、でんしゃでかいしゃへいきます。かいしゃはくじにはじまります。",
    furigana:
      "田中[たなか]さんは毎朝[まいあさ]七時[しちじ]に起[お]きます。朝[あさ]ごはんを食[た]べて、電車[でんしゃ]で会社[かいしゃ]へ行[い]きます。会社[かいしゃ]は九時[くじ]に始[はじ]まります。",
    translation:
      "Tanaka gets up at seven every morning. He eats breakfast and goes to the office by train. The office starts at nine.",
    question: {
      prompt: "田中さんは何で会社へ行きますか。",
      choices: ["電車", "バス", "車", "歩いて"],
      answerIndex: 0,
      explanation: "「電車で会社へ行きます」とあります。",
    },
  },
  {
    title: "私の家族",
    text: "私の家族は四人です。父と母と妹と私です。父は医者で、母は先生です。妹は大学生です。",
    reading:
      "わたしのかぞくはよにんです。ちちとははといもうととわたしです。ちちはいしゃで、はははせんせいです。いもうとはだいがくせいです。",
    furigana:
      "私[わたし]の家族[かぞく]は四人[よにん]です。父[ちち]と母[はは]と妹[いもうと]と私[わたし]です。父[ちち]は医者[いしゃ]で、母[はは]は先生[せんせい]です。妹[いもうと]は大学生[だいがくせい]です。",
    translation:
      "My family has four people: my father, mother, younger sister, and me. My father is a doctor and my mother is a teacher. My younger sister is a university student.",
    question: {
      prompt: "私の家族は何人ですか。",
      choices: ["三人", "四人", "五人", "六人"],
      answerIndex: 1,
      explanation: "「私の家族は四人です」とあります。",
    },
  },
  {
    title: "週末",
    text: "週末に友達と公園へ行きました。公園でお弁当を食べて、写真を撮りました。天気がよかったです。",
    reading:
      "しゅうまつにともだちとこうえんへいきました。こうえんでおべんとうをたべて、しゃしんをとりました。てんきがよかったです。",
    furigana:
      "週末[しゅうまつ]に友達[ともだち]と公園[こうえん]へ行[い]きました。公園[こうえん]でお弁当[べんとう]を食[た]べて、写真[しゃしん]を撮[と]りました。天気[てんき]がよかったです。",
    translation:
      "On the weekend I went to the park with a friend. We ate lunch in the park and took photos. The weather was good.",
    question: {
      prompt: "週末に何をしましたか。",
      choices: [
        "映画を見ました",
        "公園でお弁当を食べました",
        "買い物をしました",
        "家で寝ました",
      ],
      answerIndex: 1,
      explanation: "「公園でお弁当を食べて、写真を撮りました」とあります。",
    },
  },
  {
    title: "日本の四季",
    text: "日本には四季があります。春は桜がきれいです。夏は暑くて、よく海へ行きます。秋は紅葉がきれいです。冬は寒くて、雪が降ります。",
    reading:
      "にほんにはしきがあります。はるはさくらがきれいです。なつはあつくて、よくうみへいきます。あきはこうようがきれいです。ふゆはさむくて、ゆきがふります。",
    furigana:
      "日本[にほん]には四季[しき]があります。春[はる]は桜[さくら]がきれいです。夏[なつ]は暑[あつ]くて、よく海[うみ]へ行[い]きます。秋[あき]は紅葉[こうよう]がきれいです。冬[ふゆ]は寒[さむ]くて、雪[ゆき]が降[ふ]ります。",
    translation:
      "Japan has four seasons. In spring the cherry blossoms are beautiful. Summer is hot, and I often go to the sea. In autumn the autumn leaves are beautiful. Winter is cold, and it snows.",
    question: {
      prompt: "夏によく何をしますか。",
      choices: [
        "海へ行きます",
        "雪だるまを作ります",
        "桜を見ます",
        "紅葉を見ます",
      ],
      answerIndex: 0,
      explanation: "「夏は暑くて、よく海へ行きます」とあります。",
    },
  },
  {
    title: "図書館で",
    level: "intermediate",
    text: "私は毎週土曜日に図書館へ行きます。家から図書館まで歩いて十五分かかります。図書館は静かで、勉強をするのにいい場所です。先週は日本語の本を三冊借りました。来週返さなければなりません。",
    reading:
      "わたしはまいしゅうどようびにとしょかんへいきます。いえからとしょかんまであるいてじゅうごふんかかります。としょかんはしずかで、べんきょうをするのにいいばしょです。せんしゅうはにほんごのほんをさんさつかりました。らいしゅうかえさなければなりません。",
    furigana:
      "私[わたし]は毎週[まいしゅう]土曜日[どようび]に図書館[としょかん]へ行[い]きます。家[いえ]から図書館[としょかん]まで歩[ある]いて十五分[じゅうごふん]かかります。図書館[としょかん]は静[しず]かで、勉強[べんきょう]をするのにいい場所[ばしょ]です。先週[せんしゅう]は日本語[にほんご]の本[ほん]を三冊[さんさつ]借[か]りました。来週[らいしゅう]返[かえ]さなければなりません。",
    translation:
      "I go to the library every Saturday. It takes fifteen minutes to walk there from my house. The library is quiet and a good place to study. Last week I borrowed three Japanese books. I have to return them next week.",
    question: {
      prompt: "先週何をしましたか。",
      choices: [
        "日本語の本を三冊借りました",
        "日本語の本を三冊返しました",
        "図書館で友達に会いました",
        "家で勉強しました",
      ],
      answerIndex: 0,
      explanation: "「先週は日本語の本を三冊借りました」とあります。",
    },
  },
  {
    title: "日本の電車",
    level: "intermediate",
    text: "日本の電車は時間に正確だと言われています。朝の電車はとても混んでいますが、駅員さんは安全を守るためにいろいろな仕事をしています。電車の中では、携帯電話で話してはいけません。多くの人は静かに本を読んだり、音楽を聞いたりしています。",
    reading:
      "にほんのでんしゃはじかんにせいかくだといわれています。あさのでんしゃはとてもこんでいますが、えきいんさんはあんぜんをまもるためにいろいろなしごとをしています。でんしゃのなかでは、けいたいでんわではなしてはいけません。おおくのひとはしずかにほんをよんだり、おんがくをきいたりしています。",
    furigana:
      "日本[にほん]の電車[でんしゃ]は時間[じかん]に正確[せいかく]だと言[い]われています。朝[あさ]の電車[でんしゃ]はとても混[こ]んでいますが、駅員[えきいん]さんは安全[あんぜん]を守[まも]るためにいろいろな仕事[しごと]をしています。電車[でんしゃ]の中[なか]では、携帯電話[けいたいでんわ]で話[はな]してはいけません。多[おお]くの人[ひと]は静[しず]かに本[ほん]を読[よ]んだり、音楽[おんがく]を聞[き]いたりしています。",
    translation:
      "Japanese trains are said to be punctual. Morning trains are very crowded, and station staff do many jobs to keep people safe. Inside the train, you must not talk on a mobile phone. Many people quietly read books or listen to music.",
    question: {
      prompt: "電車の中でしてはいけないことは何ですか。",
      choices: [
        "本を読むこと",
        "音楽を聞くこと",
        "携帯電話で話すこと",
        "静かに座ること",
      ],
      answerIndex: 2,
      explanation: "「携帯電話で話してはいけません」とあります。",
    },
  },
];

const items: readonly ReadingLearningItem[] = entries.map((entry, index) => ({
  id: `ja:reading:foundation:${String(index + 1).padStart(4, "0")}`,
  languageId: "ja",
  type: "reading",
  collectionId: foundationReadingMetadata.id,
  tags: ["reading", "comprehension", "furigana"],
  level: entry.level ?? "beginner",
  data: {
    title: entry.title,
    text: entry.text,
    reading: entry.reading,
    furigana: entry.furigana,
    translation: entry.translation,
    question: {
      prompt: entry.question.prompt,
      choices: [...entry.question.choices],
      answerIndex: entry.question.answerIndex,
      explanation: entry.question.explanation,
    },
  },
}));

export const foundationReadingCollection: ContentCollection<ReadingLearningItem> =
  {
    ...foundationReadingMetadata,
    source: "builtin",
    items,
  };
