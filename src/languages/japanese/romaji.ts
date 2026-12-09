import type { InputConversionOptions } from "../types";

const VOWELS = new Set(["a", "i", "u", "e", "o"]);
const MAX_ROMAJI_LENGTH = 4;

const ROMAJI_TO_HIRAGANA: ReadonlyMap<string, string> = new Map(
  Object.entries({
    a: "あ",
    i: "い",
    u: "う",
    e: "え",
    o: "お",

    ka: "か",
    ki: "き",
    ku: "く",
    ke: "け",
    ko: "こ",

    sa: "さ",
    si: "し",
    shi: "し",
    su: "す",
    se: "せ",
    so: "そ",

    ta: "た",
    ti: "ち",
    chi: "ち",
    tu: "つ",
    tsu: "つ",
    te: "て",
    to: "と",

    na: "な",
    ni: "に",
    nu: "ぬ",
    ne: "ね",
    no: "の",

    ha: "は",
    hi: "ひ",
    hu: "ふ",
    fu: "ふ",
    he: "へ",
    ho: "ほ",

    ma: "ま",
    mi: "み",
    mu: "む",
    me: "め",
    mo: "も",

    ya: "や",
    yu: "ゆ",
    yo: "よ",

    ra: "ら",
    ri: "り",
    ru: "る",
    re: "れ",
    ro: "ろ",

    wa: "わ",
    wo: "を",

    ga: "が",
    gi: "ぎ",
    gu: "ぐ",
    ge: "げ",
    go: "ご",

    za: "ざ",
    zi: "じ",
    ji: "じ",
    zu: "ず",
    ze: "ぜ",
    zo: "ぞ",

    da: "だ",
    di: "ぢ",
    du: "づ",
    dzu: "づ",
    de: "で",
    do: "ど",

    ba: "ば",
    bi: "び",
    bu: "ぶ",
    be: "べ",
    bo: "ぼ",

    pa: "ぱ",
    pi: "ぴ",
    pu: "ぷ",
    pe: "ぺ",
    po: "ぽ",

    kya: "きゃ",
    kyu: "きゅ",
    kyo: "きょ",

    gya: "ぎゃ",
    gyu: "ぎゅ",
    gyo: "ぎょ",

    sha: "しゃ",
    shu: "しゅ",
    sho: "しょ",
    sya: "しゃ",
    syu: "しゅ",
    syo: "しょ",

    cha: "ちゃ",
    chu: "ちゅ",
    cho: "ちょ",
    cya: "ちゃ",
    cyu: "ちゅ",
    cyo: "ちょ",
    tya: "ちゃ",
    tyu: "ちゅ",
    tyo: "ちょ",

    ja: "じゃ",
    ju: "じゅ",
    jo: "じょ",
    jya: "じゃ",
    jyu: "じゅ",
    jyo: "じょ",
    zya: "じゃ",
    zyu: "じゅ",
    zyo: "じょ",

    dya: "ぢゃ",
    dyu: "ぢゅ",
    dyo: "ぢょ",

    nya: "にゃ",
    nyu: "にゅ",
    nyo: "にょ",

    hya: "ひゃ",
    hyu: "ひゅ",
    hyo: "ひょ",

    bya: "びゃ",
    byu: "びゅ",
    byo: "びょ",

    pya: "ぴゃ",
    pyu: "ぴゅ",
    pyo: "ぴょ",

    mya: "みゃ",
    myu: "みゅ",
    myo: "みょ",

    rya: "りゃ",
    ryu: "りゅ",
    ryo: "りょ",

    fya: "ふゃ",
    fyu: "ふゅ",
    fyo: "ふょ",

    va: "ゔぁ",
    vi: "ゔぃ",
    vu: "ゔ",
    ve: "ゔぇ",
    vo: "ゔぉ",

    fa: "ふぁ",
    fi: "ふぃ",
    fe: "ふぇ",
    fo: "ふぉ",

    wi: "うぃ",
    we: "うぇ",
    ye: "いぇ",

    she: "しぇ",
    je: "じぇ",
    che: "ちぇ",

    tsa: "つぁ",
    tsi: "つぃ",
    tse: "つぇ",
    tso: "つぉ",

    la: "ぁ",
    li: "ぃ",
    lu: "ぅ",
    le: "ぇ",
    lo: "ぉ",
    lya: "ゃ",
    lyu: "ゅ",
    lyo: "ょ",
    xa: "ぁ",
    xi: "ぃ",
    xu: "ぅ",
    xe: "ぇ",
    xo: "ぉ",
    xya: "ゃ",
    xyu: "ゅ",
    xyo: "ょ",
    xwa: "ゎ",
    xka: "ヵ",
    ltu: "っ",
    xtu: "っ",
    ltsu: "っ",
    xtsu: "っ",
  }),
);

function isAsciiLetter(value: string | undefined): boolean {
  return value !== undefined && value >= "a" && value <= "z";
}

function longestMatch(
  source: string,
  index: number,
): { readonly hiragana: string; readonly length: number } | undefined {
  for (let length = MAX_ROMAJI_LENGTH; length >= 1; length -= 1) {
    const candidate = source.slice(index, index + length);
    const hiragana = ROMAJI_TO_HIRAGANA.get(candidate);
    if (hiragana !== undefined) {
      return { hiragana, length };
    }
  }
  return undefined;
}

function convertRomaji(source: string): string {
  let result = "";
  let index = 0;

  while (index < source.length) {
    const character = source[index] ?? "";

    if (character === "'") {
      index += 1;
      continue;
    }
    if (character === "-") {
      result += "ー";
      index += 1;
      continue;
    }
    if (!isAsciiLetter(character)) {
      result += character;
      index += 1;
      continue;
    }

    const next = source[index + 1];
    if (isAsciiLetter(next)) {
      if (character === "t" && next === "c" && source[index + 2] === "h") {
        result += "っ";
        index += 1;
        continue;
      }
      if (
        character !== "n" &&
        character !== "m" &&
        character === next &&
        !VOWELS.has(character)
      ) {
        result += "っ";
        index += 1;
        continue;
      }
    }

    if (character === "n") {
      if (next === "'") {
        result += "ん";
        index += 2;
        continue;
      }
      if (
        next === undefined ||
        !isAsciiLetter(next) ||
        (!VOWELS.has(next) && next !== "y" && next !== "n")
      ) {
        result += "ん";
        index += 1;
        continue;
      }
      if (next === "n") {
        const afterNext = source[index + 2];
        if (
          afterNext === undefined ||
          !isAsciiLetter(afterNext) ||
          (!VOWELS.has(afterNext) && afterNext !== "y")
        ) {
          result += "ん";
          index += 2;
          continue;
        }
        result += "ん";
        index += 1;
        continue;
      }
    }

    if (character === "m") {
      if (
        next === undefined ||
        !isAsciiLetter(next) ||
        (!VOWELS.has(next) && next !== "y")
      ) {
        result += "ん";
        index += 1;
        continue;
      }
    }

    const match = longestMatch(source, index);
    if (match !== undefined) {
      result += match.hiragana;
      index += match.length;
      continue;
    }

    result += character;
    index += 1;
  }

  return result;
}

/**
 * Converts common Hepburn and IME-style romaji to hiragana. It handles
 * digraphs, sokuon, syllabic n, apostrophe-separated n, and long-vowel
 * hyphens. Unknown Latin sequences are preserved rather than guessed.
 */
export function romajiToHiragana(
  value: string,
  options: InputConversionOptions = {},
): string {
  const source = value.normalize("NFKC").toLowerCase();
  if (
    options.finalize !== false ||
    !/[nm]$/u.test(source) ||
    // "nn" is already a complete ん. Keeping the second n pending would show
    // "んn", which no Japanese input method does.
    source.endsWith("nn")
  ) {
    return convertRomaji(source);
  }

  const pending = source.slice(-1);
  return `${convertRomaji(source.slice(0, -1))}${pending}`;
}
