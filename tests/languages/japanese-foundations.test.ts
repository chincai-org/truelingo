import { describe, expect, it } from "vitest";
import {
  classifyJapaneseVerb,
  conjugateJapaneseAdjective,
  conjugateJapaneseVerb,
  japaneseLanguage,
  parseJapaneseFurigana,
  readJapaneseCounter,
  readJapaneseNumber,
} from "../../src/languages/japanese";

describe("japanese verb classification", () => {
  it.each([
    ["書く", "godan"],
    ["話す", "godan"],
    ["読む", "godan"],
    ["帰る", "godan"],
    ["走る", "godan"],
    ["食べる", "ichidan"],
    ["見る", "ichidan"],
    ["起きる", "ichidan"],
    ["する", "irregular"],
    ["勉強する", "irregular"],
    ["来る", "irregular"],
    ["くる", "irregular"],
    ["行く", "irregular"],
  ])("classifies %s as %s", (verb, expected) => {
    expect(classifyJapaneseVerb(verb)).toBe(expected);
  });
});

describe("japanese verb conjugation", () => {
  it.each([
    ["書く", "masu", "書きます"],
    ["書く", "masen", "書きません"],
    ["書く", "mashita", "書きました"],
    ["書く", "masen-deshita", "書きませんでした"],
    ["書く", "nai", "書かない"],
    ["書く", "nakatta", "書かなかった"],
    ["書く", "te", "書いて"],
    ["書く", "ta", "書いた"],
    ["書く", "tara", "書いたら"],
    ["書く", "potential", "書ける"],
    ["書く", "passive", "書かれる"],
    ["書く", "causative", "書かせる"],
    ["書く", "causative-passive", "書かせられる"],
    ["書く", "conditional", "書けば"],
    ["書く", "volitional", "書こう"],
    ["書く", "imperative", "書け"],
    ["書く", "prohibitive", "書くな"],
    ["話す", "te", "話して"],
    ["待つ", "ta", "待った"],
    ["読む", "te", "読んで"],
    ["泳ぐ", "ta", "泳いだ"],
    ["遊ぶ", "te", "遊んで"],
    ["食べる", "masu", "食べます"],
    ["食べる", "te", "食べて"],
    ["食べる", "nai", "食べない"],
    ["食べる", "potential", "食べられる"],
    ["食べる", "passive", "食べられる"],
    ["食べる", "causative", "食べさせる"],
    ["食べる", "conditional", "食べれば"],
    ["食べる", "volitional", "食べよう"],
    ["食べる", "imperative", "食べろ"],
    ["見る", "mashita", "見ました"],
    ["する", "masu", "します"],
    ["する", "te", "して"],
    ["する", "nai", "しない"],
    ["する", "potential", "できる"],
    ["する", "passive", "される"],
    ["する", "causative", "させる"],
    ["する", "conditional", "すれば"],
    ["する", "volitional", "しよう"],
    ["する", "imperative", "しろ"],
    ["勉強する", "masu", "勉強します"],
    ["勉強する", "te", "勉強して"],
    ["来る", "masu", "来ます"],
    ["来る", "te", "来て"],
    ["来る", "nai", "来ない"],
    ["来る", "potential", "来られる"],
    ["来る", "causative", "来させる"],
    ["来る", "volitional", "来よう"],
    ["くる", "masu", "きます"],
    ["くる", "te", "きて"],
    ["行く", "te", "行って"],
    ["行く", "ta", "行った"],
    ["行く", "tara", "行ったら"],
    ["行く", "masu", "行きます"],
    ["持って行く", "te", "持って行って"],
    ["持って行く", "ta", "持って行った"],
    ["持って行く", "tara", "持って行ったら"],
    ["持っていく", "te", "持っていって"],
    ["持っていく", "ta", "持っていった"],
    ["ある", "nai", "ない"],
    ["ある", "nakatta", "なかった"],
  ])("conjugates %s to %s", (verb, form, expected) => {
    expect(conjugateJapaneseVerb(verb, form)).toBe(expected);
  });

  it("returns undefined for unknown forms and non-verbs", () => {
    expect(conjugateJapaneseVerb("書く", "unknown")).toBeUndefined();
    expect(conjugateJapaneseVerb("書", "masu")).toBeUndefined();
    expect(conjugateJapaneseVerb("", "masu")).toBeUndefined();
  });
});

describe("japanese adjective conjugation", () => {
  it.each([
    ["高い", "i-adjective", "present-polite", "高いです"],
    ["高い", "i-adjective", "past-polite", "高かったです"],
    ["高い", "i-adjective", "negative-polite", "高くないです"],
    ["高い", "i-adjective", "past-negative-polite", "高くなかったです"],
    ["高い", "i-adjective", "te", "高くて"],
    ["高い", "i-adjective", "conditional", "高ければ"],
    ["高い", "i-adjective", "adverb", "高く"],
    ["高い", "i-adjective", "noun", "高さ"],
    ["静か", "na-adjective", "present-polite", "静かです"],
    ["静か", "na-adjective", "past-polite", "静かでした"],
    ["静か", "na-adjective", "negative-polite", "静かじゃないです"],
    ["静か", "na-adjective", "past-negative-polite", "静かじゃなかったです"],
    ["静か", "na-adjective", "te", "静かで"],
    ["静か", "na-adjective", "conditional", "静かなら"],
    ["静か", "na-adjective", "adverb", "静かに"],
    ["静か", "na-adjective", "noun", "静かさ"],
    ["いい", "i-adjective", "present-polite", "いいです"],
    ["いい", "i-adjective", "past-polite", "よかったです"],
    ["いい", "i-adjective", "negative-polite", "よくないです"],
    ["いい", "i-adjective", "past-negative-polite", "よくなかったです"],
    ["いい", "i-adjective", "te", "よくて"],
    ["いい", "i-adjective", "conditional", "よければ"],
    ["いい", "i-adjective", "adverb", "よく"],
    ["いい", "i-adjective", "noun", "よさ"],
    ["かっこいい", "i-adjective", "past-polite", "かっこよかったです"],
    ["かわいい", "i-adjective", "past-polite", "かわいかったです"],
  ] as const)("conjugates %s (%s) to %s", (word, wordClass, form, expected) => {
    expect(conjugateJapaneseAdjective(word, wordClass, form)).toBe(expected);
  });

  it("returns undefined for unknown adjective forms", () => {
    expect(
      conjugateJapaneseAdjective("高い", "i-adjective", "unknown"),
    ).toBeUndefined();
    expect(
      conjugateJapaneseAdjective("高", "i-adjective", "te"),
    ).toBeUndefined();
  });
});

describe("japanese number readings", () => {
  it.each([
    [0, "れい"],
    [1, "いち"],
    [4, "よん"],
    [7, "なな"],
    [9, "きゅう"],
    [10, "じゅう"],
    [11, "じゅういち"],
    [20, "にじゅう"],
    [100, "ひゃく"],
    [300, "さんびゃく"],
    [600, "ろっぴゃく"],
    [800, "はっぴゃく"],
    [1000, "せん"],
    [3000, "さんぜん"],
    [8000, "はっせん"],
    [10000, "いちまん"],
    [12345, "いちまんにせんさんびゃくよんじゅうご"],
    [100000000, "いちおく"],
    [
      999999999999,
      "きゅうせんきゅうひゃくきゅうじゅうきゅうおくきゅうせんきゅうひゃくきゅうじゅうきゅうまんきゅうせんきゅうひゃくきゅうじゅうきゅう",
    ],
  ])("reads %i as %s", (value, expected) => {
    expect(readJapaneseNumber(value)).toBe(expected);
  });

  it("rejects negative, fractional, and out-of-range values", () => {
    expect(readJapaneseNumber(-1)).toBeUndefined();
    expect(readJapaneseNumber(1.5)).toBeUndefined();
    expect(readJapaneseNumber(1_000_000_000_000)).toBeUndefined();
    expect(readJapaneseNumber(Number.NaN)).toBeUndefined();
  });

  it.each([
    [1, "つ", "ひとつ"],
    [8, "つ", "やっつ"],
    [10, "つ", "とお"],
    [11, "つ", undefined],
    [1, "人", "ひとり"],
    [2, "人", "ふたり"],
    [4, "人", "よにん"],
    [7, "人", "しちにん"],
    [14, "人", "じゅうよにん"],
    [20, "人", "にじゅうにん"],
    [1, "本", "いっぽん"],
    [3, "本", "さんぼん"],
    [6, "本", "ろっぽん"],
    [8, "本", "はっぽん"],
    [10, "本", "じゅっぽん"],
    [11, "本", "じゅういっぽん"],
    [100, "本", "ひゃっぽん"],
    [1000, "本", "せんぼん"],
    [1, "匹", "いっぴき"],
    [3, "匹", "さんびき"],
    [1, "枚", "いちまい"],
    [4, "枚", "よんまい"],
    [1, "回", "いっかい"],
    [6, "回", "ろっかい"],
    [10, "回", "じゅっかい"],
    [100, "回", "ひゃっかい"],
    [1, "歳", "いっさい"],
    [8, "歳", "はっさい"],
    [20, "歳", "はたち"],
    [4, "歳", "よんさい"],
    [4, "月", "しがつ"],
    [7, "月", "しちがつ"],
    [9, "月", "くがつ"],
    [12, "月", "じゅうにがつ"],
    [13, "月", undefined],
    [1, "日", "ついたち"],
    [4, "日", "よっか"],
    [14, "日", "じゅうよっか"],
    [17, "日", "じゅうしちにち"],
    [19, "日", "じゅうくにち"],
    [20, "日", "はつか"],
    [24, "日", "にじゅうよっか"],
    [0, "時", "れいじ"],
    [4, "時", "よじ"],
    [7, "時", "しちじ"],
    [9, "時", "くじ"],
    [14, "時", "じゅうよじ"],
    [17, "時", "じゅうしちじ"],
    [19, "時", "じゅうくじ"],
    [24, "時", "にじゅうよじ"],
    [1, "分", "いっぷん"],
    [4, "分", "よんぷん"],
    [10, "分", "じゅっぷん"],
    [100, "分", "ひゃっぷん"],
    [4, "円", "よえん"],
    [1, "円", "いちえん"],
    [4, "年", "よねん"],
    [1, "杯", "いっぱい"],
    [3, "杯", "さんばい"],
    [1, "冊", "いっさつ"],
    [1, "階", "いっかい"],
    [3, "階", "さんがい"],
    [1, "軒", "いっけん"],
    [3, "軒", "さんげん"],
    [1, "個", "いっこ"],
    [6, "個", "ろっこ"],
  ])("reads %i%s as %s", (value, counter, expected) => {
    expect(readJapaneseCounter(value, counter)).toBe(expected);
  });

  it("returns undefined for unsupported counters and invalid values", () => {
    expect(readJapaneseCounter(1, "不明")).toBeUndefined();
    expect(readJapaneseCounter(-1, "本")).toBeUndefined();
    expect(readJapaneseCounter(1.5, "本")).toBeUndefined();
  });

  it("exposes the number and counter capabilities on the language module", () => {
    expect(japaneseLanguage.capabilities.numberReading).toBe(true);
    expect(japaneseLanguage.readNumber?.(42)).toBe("よんじゅうに");
    expect(japaneseLanguage.readCounter?.(3, "本")).toBe("さんぼん");
  });
});

describe("japanese furigana", () => {
  it("parses bracket annotations on kanji runs", () => {
    expect(parseJapaneseFurigana("私[わたし]は学生[がくせい]です。")).toEqual([
      { text: "私", reading: "わたし" },
      { text: "は" },
      { text: "学生", reading: "がくせい" },
      { text: "です。" },
    ]);
  });

  it("parses explicit base and reading annotations", () => {
    expect(parseJapaneseFurigana("{食べる|たべる}。")).toEqual([
      { text: "食べる", reading: "たべる" },
      { text: "。" },
    ]);
  });

  it("merges adjacent plain text and keeps malformed annotations literal", () => {
    expect(parseJapaneseFurigana("こんにちは")).toEqual([
      { text: "こんにちは" },
    ]);
    expect(parseJapaneseFurigana("私[わたし")).toEqual([{ text: "私[わたし" }]);
    expect(parseJapaneseFurigana("私[]")).toEqual([{ text: "私[]" }]);
    expect(parseJapaneseFurigana("{|よみ}")).toEqual([{ text: "{|よみ}" }]);
  });

  it("exposes the furigana capability on the language module", () => {
    expect(japaneseLanguage.capabilities.furigana).toBe(true);
    expect(japaneseLanguage.parseFurigana?.("日本[にほん]")).toEqual([
      { text: "日本", reading: "にほん" },
    ]);
  });
});
