import type { ConjugationWordClass } from "../types";

export type JapaneseVerbClass = "godan" | "ichidan" | "irregular";

interface GodanRow {
  readonly a: string;
  readonly i: string;
  readonly e: string;
  readonly o: string;
}

const GODAN_ROWS: Readonly<Record<string, GodanRow>> = {
  う: { a: "わ", i: "い", e: "え", o: "お" },
  く: { a: "か", i: "き", e: "け", o: "こ" },
  ぐ: { a: "が", i: "ぎ", e: "げ", o: "ご" },
  す: { a: "さ", i: "し", e: "せ", o: "そ" },
  つ: { a: "た", i: "ち", e: "て", o: "と" },
  ぬ: { a: "な", i: "に", e: "ね", o: "の" },
  ぶ: { a: "ば", i: "び", e: "べ", o: "ぼ" },
  む: { a: "ま", i: "み", e: "め", o: "も" },
  る: { a: "ら", i: "り", e: "れ", o: "ろ" },
};

const ICHIDAN_PRECEDING = new Set([
  "い",
  "き",
  "ぎ",
  "し",
  "じ",
  "ち",
  "ぢ",
  "に",
  "ひ",
  "び",
  "ぴ",
  "み",
  "り",
  "え",
  "け",
  "げ",
  "せ",
  "ぜ",
  "て",
  "で",
  "ね",
  "へ",
  "べ",
  "ぺ",
  "め",
  "れ",
]);

/**
 * Common godan verbs that end in る after an i/e-row kana. The heuristic alone
 * misclassifies these, so they are listed explicitly.
 */
const GODAN_RU_EXCEPTIONS = new Set([
  "帰る",
  "入る",
  "走る",
  "切る",
  "知る",
  "要る",
  "限る",
  "滑る",
  "蹴る",
  "混じる",
  "減る",
  "焦る",
  "湿る",
  "茂る",
  "照る",
  "握る",
  "練る",
  "参る",
  "散る",
  "罵る",
  "捻る",
  "陥る",
  "蘇る",
]);

const IRREGULAR_VERBS = new Set([
  "する",
  "来る",
  "くる",
  "行く",
  "いく",
  "ある",
]);

/**
 * Ichidan verbs whose stem is a single kanji cannot be classified by the
 * preceding-kana heuristic. These common verbs are listed explicitly.
 */
const ICHIDAN_KANJI_VERBS = new Set([
  "見る",
  "着る",
  "寝る",
  "出る",
  "居る",
  "似る",
  "射る",
  "煮る",
  "得る",
]);

export const JAPANESE_VERB_FORMS = [
  "masu",
  "masen",
  "mashita",
  "masen-deshita",
  "nai",
  "nakatta",
  "te",
  "ta",
  "tara",
  "potential",
  "passive",
  "causative",
  "causative-passive",
  "conditional",
  "volitional",
  "imperative",
  "prohibitive",
] as const;

export type JapaneseVerbForm = (typeof JAPANESE_VERB_FORMS)[number];

export const JAPANESE_ADJECTIVE_FORMS = [
  "present-polite",
  "past-polite",
  "negative-polite",
  "past-negative-polite",
  "te",
  "conditional",
  "adverb",
  "noun",
] as const;

export type JapaneseAdjectiveForm = (typeof JAPANESE_ADJECTIVE_FORMS)[number];

function lastCharacter(value: string): string {
  return value.slice(-1);
}

function isKana(value: string): boolean {
  return /^[\u3040-\u309f\u30a0-\u30ff]$/u.test(value);
}

/**
 * Classifies a dictionary-form verb. The i/e-row る heuristic is the standard
 * one, with a list of common godan exceptions.
 */
export function classifyJapaneseVerb(
  dictionaryForm: string,
): JapaneseVerbClass {
  if (dictionaryForm.length < 2) {
    throw new TypeError("A Japanese verb needs at least two characters.");
  }
  if (
    IRREGULAR_VERBS.has(dictionaryForm) ||
    dictionaryForm.endsWith("する") ||
    dictionaryForm.endsWith("来る") ||
    dictionaryForm.endsWith("くる")
  ) {
    return "irregular";
  }
  if (ICHIDAN_KANJI_VERBS.has(dictionaryForm)) {
    return "ichidan";
  }
  if (!dictionaryForm.endsWith("る")) {
    return "godan";
  }
  const preceding = dictionaryForm.slice(-2, -1);
  if (
    ICHIDAN_PRECEDING.has(preceding) &&
    !GODAN_RU_EXCEPTIONS.has(dictionaryForm)
  ) {
    return "ichidan";
  }
  return "godan";
}

function godanStem(
  word: string,
): { readonly stem: string; readonly row: GodanRow } | undefined {
  const ending = lastCharacter(word);
  const row = GODAN_ROWS[ending];
  if (row === undefined) {
    return undefined;
  }
  return { stem: word.slice(0, -1), row };
}

/**
 * 行く has an irregular te/ta form, and compounds keep the same change:
 * 持って行く becomes 持って行って rather than 持って行いて.
 */
function isIkuVerb(word: string): boolean {
  return (
    word === "行く" ||
    word === "いく" ||
    word.endsWith("行く") ||
    word.endsWith("いく")
  );
}

function godanTeTa(
  word: string,
): { readonly te: string; readonly ta: string } | undefined {
  const ending = lastCharacter(word);
  const stem = word.slice(0, -1);
  switch (ending) {
    case "う":
    case "つ":
    case "る":
      return { te: `${stem}って`, ta: `${stem}った` };
    case "む":
    case "ぶ":
    case "ぬ":
      return { te: `${stem}んで`, ta: `${stem}んだ` };
    case "く":
      return { te: `${stem}いて`, ta: `${stem}いた` };
    case "ぐ":
      return { te: `${stem}いで`, ta: `${stem}いだ` };
    case "す":
      return { te: `${stem}して`, ta: `${stem}した` };
    default:
      return undefined;
  }
}

function conjugateGodan(
  dictionaryForm: string,
  form: JapaneseVerbForm,
): string | undefined {
  const stem = godanStem(dictionaryForm);
  const teTa = godanTeTa(dictionaryForm);
  if (stem === undefined || teTa === undefined) {
    return undefined;
  }
  const { row } = stem;
  switch (form) {
    case "masu":
      return `${stem.stem}${row.i}ます`;
    case "masen":
      return `${stem.stem}${row.i}ません`;
    case "mashita":
      return `${stem.stem}${row.i}ました`;
    case "masen-deshita":
      return `${stem.stem}${row.i}ませんでした`;
    case "nai":
      return dictionaryForm === "ある" ? "ない" : `${stem.stem}${row.a}ない`;
    case "nakatta":
      return dictionaryForm === "ある"
        ? "なかった"
        : `${stem.stem}${row.a}なかった`;
    case "te":
      return isIkuVerb(dictionaryForm) ? `${stem.stem}って` : teTa.te;
    case "ta":
      return isIkuVerb(dictionaryForm) ? `${stem.stem}った` : teTa.ta;
    case "tara":
      return isIkuVerb(dictionaryForm) ? `${stem.stem}ったら` : `${teTa.ta}ら`;
    case "potential":
      return `${stem.stem}${row.e}る`;
    case "passive":
      return `${stem.stem}${row.a}れる`;
    case "causative":
      return `${stem.stem}${row.a}せる`;
    case "causative-passive":
      return `${stem.stem}${row.a}せられる`;
    case "conditional":
      return `${stem.stem}${row.e}ば`;
    case "volitional":
      return `${stem.stem}${row.o}う`;
    case "imperative":
      return `${stem.stem}${row.e}`;
    case "prohibitive":
      return `${dictionaryForm}な`;
  }
}

function conjugateIchidan(
  dictionaryForm: string,
  form: JapaneseVerbForm,
): string | undefined {
  const stem = dictionaryForm.slice(0, -1);
  switch (form) {
    case "masu":
      return `${stem}ます`;
    case "masen":
      return `${stem}ません`;
    case "mashita":
      return `${stem}ました`;
    case "masen-deshita":
      return `${stem}ませんでした`;
    case "nai":
      return `${stem}ない`;
    case "nakatta":
      return `${stem}なかった`;
    case "te":
      return `${stem}て`;
    case "ta":
      return `${stem}た`;
    case "tara":
      return `${stem}たら`;
    case "potential":
      return `${stem}られる`;
    case "passive":
      return `${stem}られる`;
    case "causative":
      return `${stem}させる`;
    case "causative-passive":
      return `${stem}させられる`;
    case "conditional":
      return `${stem}れば`;
    case "volitional":
      return `${stem}よう`;
    case "imperative":
      return `${stem}ろ`;
    case "prohibitive":
      return `${dictionaryForm}な`;
  }
}

function conjugateSuru(dictionaryForm: string, form: JapaneseVerbForm): string {
  const prefix = dictionaryForm.slice(0, -2);
  const forms: Readonly<Record<JapaneseVerbForm, string>> = {
    masu: `${prefix}します`,
    masen: `${prefix}しません`,
    mashita: `${prefix}しました`,
    "masen-deshita": `${prefix}しませんでした`,
    nai: `${prefix}しない`,
    nakatta: `${prefix}しなかった`,
    te: `${prefix}して`,
    ta: `${prefix}した`,
    tara: `${prefix}したら`,
    potential: `${prefix}できる`,
    passive: `${prefix}される`,
    causative: `${prefix}させる`,
    "causative-passive": `${prefix}させられる`,
    conditional: `${prefix}すれば`,
    volitional: `${prefix}しよう`,
    imperative: `${prefix}しろ`,
    prohibitive: `${prefix}するな`,
  };
  return forms[form];
}

function conjugateKuru(dictionaryForm: string, form: JapaneseVerbForm): string {
  const kanji = dictionaryForm.endsWith("来る");
  const prefix = dictionaryForm.slice(0, -2);
  const forms = kanji
    ? {
        masu: `${prefix}来ます`,
        masen: `${prefix}来ません`,
        mashita: `${prefix}来ました`,
        "masen-deshita": `${prefix}来ませんでした`,
        nai: `${prefix}来ない`,
        nakatta: `${prefix}来なかった`,
        te: `${prefix}来て`,
        ta: `${prefix}来た`,
        tara: `${prefix}来たら`,
        potential: `${prefix}来られる`,
        passive: `${prefix}来られる`,
        causative: `${prefix}来させる`,
        "causative-passive": `${prefix}来させられる`,
        conditional: `${prefix}来れば`,
        volitional: `${prefix}来よう`,
        imperative: `${prefix}来い`,
        prohibitive: `${prefix}来るな`,
      }
    : {
        masu: `${prefix}きます`,
        masen: `${prefix}きません`,
        mashita: `${prefix}きました`,
        "masen-deshita": `${prefix}きませんでした`,
        nai: `${prefix}こない`,
        nakatta: `${prefix}こなかった`,
        te: `${prefix}きて`,
        ta: `${prefix}きた`,
        tara: `${prefix}きたら`,
        potential: `${prefix}こられる`,
        passive: `${prefix}こられる`,
        causative: `${prefix}こさせる`,
        "causative-passive": `${prefix}こさせられる`,
        conditional: `${prefix}くれば`,
        volitional: `${prefix}こよう`,
        imperative: `${prefix}こい`,
        prohibitive: `${prefix}くるな`,
      };
  return forms[form];
}

/**
 * Conjugates a Japanese verb while preserving any kanji in the dictionary
 * form. Returns undefined for an unknown form or a string that is not a verb.
 */
export function conjugateJapaneseVerb(
  dictionaryForm: string,
  form: string,
): string | undefined {
  if (dictionaryForm.length < 2 || !isKana(lastCharacter(dictionaryForm))) {
    return undefined;
  }
  if (!(JAPANESE_VERB_FORMS as readonly string[]).includes(form)) {
    return undefined;
  }
  const typedForm = form as JapaneseVerbForm;
  const verbClass = classifyJapaneseVerb(dictionaryForm);

  if (verbClass === "irregular") {
    if (dictionaryForm.endsWith("する")) {
      return conjugateSuru(dictionaryForm, typedForm);
    }
    if (dictionaryForm.endsWith("来る") || dictionaryForm.endsWith("くる")) {
      return conjugateKuru(dictionaryForm, typedForm);
    }
    return conjugateGodan(dictionaryForm, typedForm);
  }
  return verbClass === "ichidan"
    ? conjugateIchidan(dictionaryForm, typedForm)
    : conjugateGodan(dictionaryForm, typedForm);
}

/**
 * いい and a small set of compounds use よ- stems. かわいい is a regular
 * i-adjective despite ending in いい, so this is an explicit list rather than a
 * suffix rule.
 */
const IRREGULAR_II_STEMS: Readonly<Record<string, string>> = {
  いい: "よ",
  よい: "よ",
  かっこいい: "かっこよ",
  気持ちいい: "気持ちよ",
  気持いい: "気持よ",
};

function conjugateIAdjective(
  word: string,
  form: JapaneseAdjectiveForm,
): string | undefined {
  if (!word.endsWith("い") || word.length < 2) {
    return undefined;
  }
  const stem = IRREGULAR_II_STEMS[word] ?? word.slice(0, -1);
  switch (form) {
    case "present-polite":
      return `${word}です`;
    case "past-polite":
      return `${stem}かったです`;
    case "negative-polite":
      return `${stem}くないです`;
    case "past-negative-polite":
      return `${stem}くなかったです`;
    case "te":
      return `${stem}くて`;
    case "conditional":
      return `${stem}ければ`;
    case "adverb":
      return `${stem}く`;
    case "noun":
      return `${stem}さ`;
  }
}

function conjugateNaAdjective(
  word: string,
  form: JapaneseAdjectiveForm,
): string | undefined {
  if (word.length === 0) {
    return undefined;
  }
  switch (form) {
    case "present-polite":
      return `${word}です`;
    case "past-polite":
      return `${word}でした`;
    case "negative-polite":
      return `${word}じゃないです`;
    case "past-negative-polite":
      return `${word}じゃなかったです`;
    case "te":
      return `${word}で`;
    case "conditional":
      return `${word}なら`;
    case "adverb":
      return `${word}に`;
    case "noun":
      return `${word}さ`;
  }
}

export function conjugateJapaneseAdjective(
  word: string,
  wordClass: "i-adjective" | "na-adjective",
  form: string,
): string | undefined {
  if (!(JAPANESE_ADJECTIVE_FORMS as readonly string[]).includes(form)) {
    return undefined;
  }
  const typedForm = form as JapaneseAdjectiveForm;
  return wordClass === "i-adjective"
    ? conjugateIAdjective(word, typedForm)
    : conjugateNaAdjective(word, typedForm);
}

export function isJapaneseVerbClass(
  value: string,
): value is ConjugationWordClass {
  return (
    value === "godan" ||
    value === "ichidan" ||
    value === "irregular" ||
    value === "i-adjective" ||
    value === "na-adjective"
  );
}
