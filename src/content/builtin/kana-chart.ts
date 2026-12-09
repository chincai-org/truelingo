import type { ContentCollection, KanaGroup, KanaLearningItem } from "../types";

interface KanaEntry {
  readonly character: string;
  readonly romaji: readonly string[];
  readonly group: KanaGroup;
}

const BASIC: readonly (readonly [string, ...string[]])[] = [
  ["あ", "a"],
  ["い", "i"],
  ["う", "u"],
  ["え", "e"],
  ["お", "o"],
  ["か", "ka"],
  ["き", "ki"],
  ["く", "ku"],
  ["け", "ke"],
  ["こ", "ko"],
  ["さ", "sa"],
  ["し", "shi"],
  ["す", "su"],
  ["せ", "se"],
  ["そ", "so"],
  ["た", "ta"],
  ["ち", "chi"],
  ["つ", "tsu"],
  ["て", "te"],
  ["と", "to"],
  ["な", "na"],
  ["に", "ni"],
  ["ぬ", "nu"],
  ["ね", "ne"],
  ["の", "no"],
  ["は", "ha"],
  ["ひ", "hi"],
  ["ふ", "fu"],
  ["へ", "he"],
  ["ほ", "ho"],
  ["ま", "ma"],
  ["み", "mi"],
  ["む", "mu"],
  ["め", "me"],
  ["も", "mo"],
  ["や", "ya"],
  ["ゆ", "yu"],
  ["よ", "yo"],
  ["ら", "ra"],
  ["り", "ri"],
  ["る", "ru"],
  ["れ", "re"],
  ["ろ", "ro"],
  ["わ", "wa"],
  ["を", "wo", "o"],
  ["ん", "n"],
];

const DAKUTEN: readonly (readonly [string, ...string[]])[] = [
  ["が", "ga"],
  ["ぎ", "gi"],
  ["ぐ", "gu"],
  ["げ", "ge"],
  ["ご", "go"],
  ["ざ", "za"],
  ["じ", "ji"],
  ["ず", "zu"],
  ["ぜ", "ze"],
  ["ぞ", "zo"],
  ["だ", "da"],
  ["ぢ", "ji", "di"],
  ["づ", "zu", "du"],
  ["で", "de"],
  ["ど", "do"],
  ["ば", "ba"],
  ["び", "bi"],
  ["ぶ", "bu"],
  ["べ", "be"],
  ["ぼ", "bo"],
];

const HANDAKUTEN: readonly (readonly [string, ...string[]])[] = [
  ["ぱ", "pa"],
  ["ぴ", "pi"],
  ["ぷ", "pu"],
  ["ぺ", "pe"],
  ["ぽ", "po"],
];

const COMBINATION: readonly (readonly [string, ...string[]])[] = [
  ["きゃ", "kya"],
  ["きゅ", "kyu"],
  ["きょ", "kyo"],
  ["しゃ", "sha"],
  ["しゅ", "shu"],
  ["しょ", "sho"],
  ["ちゃ", "cha"],
  ["ちゅ", "chu"],
  ["ちょ", "cho"],
  ["にゃ", "nya"],
  ["にゅ", "nyu"],
  ["にょ", "nyo"],
  ["ひゃ", "hya"],
  ["ひゅ", "hyu"],
  ["ひょ", "hyo"],
  ["みゃ", "mya"],
  ["みゅ", "myu"],
  ["みょ", "myo"],
  ["りゃ", "rya"],
  ["りゅ", "ryu"],
  ["りょ", "ryo"],
  ["ぎゃ", "gya"],
  ["ぎゅ", "gyu"],
  ["ぎょ", "gyo"],
  ["じゃ", "ja"],
  ["じゅ", "ju"],
  ["じょ", "jo"],
  ["びゃ", "bya"],
  ["びゅ", "byu"],
  ["びょ", "byo"],
  ["ぴゃ", "pya"],
  ["ぴゅ", "pyu"],
  ["ぴょ", "pyo"],
];

function withGroup(
  rows: readonly (readonly [string, ...string[]])[],
  group: KanaGroup,
): KanaEntry[] {
  return rows.map(([character, ...romaji]) => ({
    character,
    romaji,
    group,
  }));
}

const HIRAGANA_ENTRIES: readonly KanaEntry[] = [
  ...withGroup(BASIC, "basic"),
  ...withGroup(DAKUTEN, "dakuten"),
  ...withGroup(HANDAKUTEN, "handakuten"),
  ...withGroup(COMBINATION, "combination"),
];

const KATAKANA_OFFSET = 0x30a1 - 0x3041;

function toKatakana(value: string): string {
  return [...value]
    .map((character) => {
      const codePoint = character.codePointAt(0) ?? 0;
      return codePoint >= 0x3041 && codePoint <= 0x3096
        ? String.fromCodePoint(codePoint + KATAKANA_OFFSET)
        : character;
    })
    .join("");
}

export interface KanaCollectionMetadata {
  readonly id: string;
  readonly languageId: string;
  readonly category: "kana";
  readonly name: string;
  readonly description: string;
  readonly version: string;
}

function buildCollection(
  metadata: KanaCollectionMetadata,
  script: "hiragana" | "katakana",
  entries: readonly KanaEntry[],
): ContentCollection<KanaLearningItem> {
  const items = entries.map((entry, index) => {
    const character =
      script === "hiragana" ? entry.character : toKatakana(entry.character);
    return {
      id: `ja:kana:${script}:${entry.group}:${String(index + 1).padStart(4, "0")}`,
      languageId: "ja",
      type: "kana" as const,
      collectionId: metadata.id,
      tags: [script, entry.group, "kana"],
      level: "beginner",
      data: {
        character,
        romaji: [...entry.romaji],
        script,
        group: entry.group,
      },
    };
  });

  return { ...metadata, source: "builtin", items };
}

export function createHiraganaCollection(
  metadata: KanaCollectionMetadata,
): ContentCollection<KanaLearningItem> {
  return buildCollection(metadata, "hiragana", HIRAGANA_ENTRIES);
}

export function createKatakanaCollection(
  metadata: KanaCollectionMetadata,
): ContentCollection<KanaLearningItem> {
  return buildCollection(metadata, "katakana", HIRAGANA_ENTRIES);
}

export const kanaChartCounts = {
  basic: BASIC.length,
  dakuten: DAKUTEN.length,
  handakuten: HANDAKUTEN.length,
  combination: COMBINATION.length,
  total: HIRAGANA_ENTRIES.length,
} as const;
