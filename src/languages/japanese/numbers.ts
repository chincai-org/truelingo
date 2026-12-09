const DIGITS = [
  "",
  "いち",
  "に",
  "さん",
  "よん",
  "ご",
  "ろく",
  "なな",
  "はち",
  "きゅう",
] as const;

const GROUP_UNITS = ["", "まん", "おく"] as const;

function readGroup(value: number): string {
  const thousands = Math.floor(value / 1000);
  const hundreds = Math.floor((value % 1000) / 100);
  const tens = Math.floor((value % 100) / 10);
  const ones = value % 10;
  let result = "";

  if (thousands > 0) {
    result +=
      thousands === 1
        ? "せん"
        : thousands === 3
          ? "さんぜん"
          : thousands === 8
            ? "はっせん"
            : `${DIGITS[thousands]}せん`;
  }
  if (hundreds > 0) {
    result +=
      hundreds === 1
        ? "ひゃく"
        : hundreds === 3
          ? "さんびゃく"
          : hundreds === 6
            ? "ろっぴゃく"
            : hundreds === 8
              ? "はっぴゃく"
              : `${DIGITS[hundreds]}ひゃく`;
  }
  if (tens > 0) {
    result += tens === 1 ? "じゅう" : `${DIGITS[tens]}じゅう`;
  }
  if (ones > 0) {
    result += DIGITS[ones];
  }
  return result;
}

/**
 * Reads an integer using standard Japanese number readings. Values outside the
 * supported range return undefined instead of producing a guessed reading.
 */
export function readJapaneseNumber(value: number): string | undefined {
  if (!Number.isInteger(value) || value < 0) {
    return undefined;
  }
  if (value === 0) {
    return "れい";
  }
  // 9999億 is the largest value handled here. 兆 has additional sound changes
  // that are not needed by the built-in learning content yet.
  if (value >= 1_000_000_000_000) {
    return undefined;
  }

  const groups: number[] = [];
  let remaining = value;
  while (remaining > 0) {
    groups.push(remaining % 10_000);
    remaining = Math.floor(remaining / 10_000);
  }

  let result = "";
  for (let index = groups.length - 1; index >= 0; index -= 1) {
    const group = groups[index] ?? 0;
    if (group === 0) {
      continue;
    }
    const unit = GROUP_UNITS[index];
    if (unit === undefined) {
      return undefined;
    }
    result += readGroup(group);
    if (unit.length > 0) {
      result += unit;
    }
  }
  return result;
}

function replaceEnding(
  reading: string,
  ending: string,
  replacement: string,
): string {
  return reading.endsWith(ending)
    ? `${reading.slice(0, -ending.length)}${replacement}`
    : `${reading}${replacement}`;
}

function replaceIfEnding(
  reading: string,
  ending: string,
  replacement: string,
): string {
  return reading.endsWith(ending)
    ? `${reading.slice(0, -ending.length)}${replacement}`
    : reading;
}

function lastDigit(value: number): number {
  return value % 10;
}

/** Counters that use the ぽん/ぼん/ほん alternation. */
function readPbCounter(
  value: number,
  reading: string,
  sounds: { readonly p: string; readonly b: string; readonly h: string },
): string {
  switch (lastDigit(value)) {
    case 1:
      return replaceEnding(reading, "いち", `いっ${sounds.p}`);
    case 3:
      return `${reading}${sounds.b}`;
    case 6:
      return replaceEnding(reading, "ろく", `ろっ${sounds.p}`);
    case 8:
      return replaceEnding(reading, "はち", `はっ${sounds.p}`);
    case 0:
      if (reading.endsWith("じゅう")) {
        return replaceEnding(reading, "じゅう", `じゅっ${sounds.p}`);
      }
      if (reading === "ひゃく") {
        return `ひゃっ${sounds.p}`;
      }
      if (reading.endsWith("せん") || reading.endsWith("まん")) {
        return `${reading}${sounds.b}`;
      }
      return `${reading}${sounds.h}`;
    default:
      return `${reading}${sounds.h}`;
  }
}

function readTsu(value: number): string | undefined {
  const readings = [
    "",
    "ひとつ",
    "ふたつ",
    "みっつ",
    "よっつ",
    "いつつ",
    "むっつ",
    "ななつ",
    "やっつ",
    "ここのつ",
    "とお",
  ];
  return value >= 1 && value <= 10 ? readings[value] : undefined;
}

function readPeople(value: number): string {
  if (value === 1) {
    return "ひとり";
  }
  if (value === 2) {
    return "ふたり";
  }
  switch (lastDigit(value)) {
    case 4:
      return replaceEnding(readJapaneseNumber(value) ?? "", "よん", "よにん");
    case 7:
      return replaceEnding(readJapaneseNumber(value) ?? "", "なな", "しちにん");
    default:
      return `${readJapaneseNumber(value)}にん`;
  }
}

function readMonth(value: number): string | undefined {
  const readings = [
    "",
    "いちがつ",
    "にがつ",
    "さんがつ",
    "しがつ",
    "ごがつ",
    "ろくがつ",
    "しちがつ",
    "はちがつ",
    "くがつ",
    "じゅうがつ",
    "じゅういちがつ",
    "じゅうにがつ",
  ];
  return value >= 1 && value <= 12 ? readings[value] : undefined;
}

function readDay(value: number): string | undefined {
  const irregular: Readonly<Record<number, string>> = {
    1: "ついたち",
    2: "ふつか",
    3: "みっか",
    4: "よっか",
    5: "いつか",
    6: "むいか",
    7: "なのか",
    8: "ようか",
    9: "ここのか",
    10: "とおか",
    14: "じゅうよっか",
    20: "はつか",
    24: "にじゅうよっか",
  };
  const fixed = irregular[value];
  if (fixed !== undefined) {
    return fixed;
  }
  if (value < 11 || value > 31) {
    return undefined;
  }
  const number = readJapaneseNumber(value);
  if (number === undefined) {
    return undefined;
  }
  return `${replaceIfEnding(
    replaceIfEnding(replaceIfEnding(number, "よん", "よ"), "なな", "しち"),
    "きゅう",
    "く",
  )}にち`;
}

function readHour(value: number): string | undefined {
  if (value < 0 || value > 24) {
    return undefined;
  }
  if (value === 0) {
    return "れいじ";
  }
  const reading = readJapaneseNumber(value);
  if (reading === undefined) {
    return undefined;
  }
  // The 4/7/9 sound changes apply to the final digit in compound hours too:
  // 14時 is じゅうよじ, not じゅうよんじ.
  const hour = replaceIfEnding(
    replaceIfEnding(replaceIfEnding(reading, "よん", "よ"), "なな", "しち"),
    "きゅう",
    "く",
  );
  return `${hour}じ`;
}

function readMinute(value: number): string {
  const reading = readJapaneseNumber(value) ?? "";
  switch (lastDigit(value)) {
    case 1:
      return replaceEnding(reading, "いち", "いっぷん");
    case 3:
      return `${reading}ぷん`;
    case 4:
      return `${reading}ぷん`;
    case 6:
      return replaceEnding(reading, "ろく", "ろっぷん");
    case 8:
      return replaceEnding(reading, "はち", "はっぷん");
    case 0:
      if (reading.endsWith("じゅう")) {
        return replaceEnding(reading, "じゅう", "じゅっぷん");
      }
      if (reading === "ひゃく") {
        return "ひゃっぷん";
      }
      if (reading.endsWith("せん") || reading.endsWith("まん")) {
        return `${reading}ぷん`;
      }
      return `${reading}ふん`;
    default:
      return `${reading}ふん`;
  }
}

function readCounterValue(value: number, counter: string): string | undefined {
  const reading = readJapaneseNumber(value);
  if (reading === undefined) {
    return undefined;
  }
  switch (counter) {
    case "":
      return reading;
    case "つ":
      return readTsu(value);
    case "人":
      return readPeople(value);
    case "本":
      return readPbCounter(value, reading, {
        p: "ぽん",
        b: "ぼん",
        h: "ほん",
      });
    case "匹":
      return readPbCounter(value, reading, {
        p: "ぴき",
        b: "びき",
        h: "ひき",
      });
    case "杯":
      return readPbCounter(value, reading, {
        p: "ぱい",
        b: "ばい",
        h: "はい",
      });
    case "分":
      return readMinute(value);
    case "回":
      switch (lastDigit(value)) {
        case 1:
          return replaceEnding(reading, "いち", "いっかい");
        case 6:
          return replaceEnding(reading, "ろく", "ろっかい");
        case 8:
          return replaceEnding(reading, "はち", "はっかい");
        case 0:
          if (reading.endsWith("じゅう")) {
            return replaceEnding(reading, "じゅう", "じゅっかい");
          }
          return reading === "ひゃく" ? "ひゃっかい" : `${reading}かい`;
        default:
          return `${reading}かい`;
      }
    case "歳":
      if (value === 20) {
        return "はたち";
      }
      switch (lastDigit(value)) {
        case 1:
          return replaceEnding(reading, "いち", "いっさい");
        case 8:
          return replaceEnding(reading, "はち", "はっさい");
        case 0:
          if (reading.endsWith("じゅう")) {
            return replaceEnding(reading, "じゅう", "じゅっさい");
          }
          return `${reading}さい`;
        default:
          return `${reading}さい`;
      }
    case "個":
      switch (lastDigit(value)) {
        case 1:
          return replaceEnding(reading, "いち", "いっこ");
        case 6:
          return replaceEnding(reading, "ろく", "ろっこ");
        case 8:
          return replaceEnding(reading, "はち", "はっこ");
        case 0:
          if (reading.endsWith("じゅう")) {
            return replaceEnding(reading, "じゅう", "じゅっこ");
          }
          return reading === "ひゃく" ? "ひゃっこ" : `${reading}こ`;
        default:
          return `${reading}こ`;
      }
    case "冊":
      switch (lastDigit(value)) {
        case 1:
          return replaceEnding(reading, "いち", "いっさつ");
        case 8:
          return replaceEnding(reading, "はち", "はっさつ");
        case 0:
          if (reading.endsWith("じゅう")) {
            return replaceEnding(reading, "じゅう", "じゅっさつ");
          }
          return `${reading}さつ`;
        default:
          return `${reading}さつ`;
      }
    case "階":
      switch (lastDigit(value)) {
        case 1:
          return replaceEnding(reading, "いち", "いっかい");
        case 3:
          return `${reading}がい`;
        case 6:
          return replaceEnding(reading, "ろく", "ろっかい");
        case 8:
          return replaceEnding(reading, "はち", "はっかい");
        case 0:
          if (reading.endsWith("じゅう")) {
            return replaceEnding(reading, "じゅう", "じゅっかい");
          }
          return reading === "ひゃく" ? "ひゃっかい" : `${reading}かい`;
        default:
          return `${reading}かい`;
      }
    case "軒":
      switch (lastDigit(value)) {
        case 1:
          return replaceEnding(reading, "いち", "いっけん");
        case 3:
          return `${reading}げん`;
        case 6:
          return replaceEnding(reading, "ろく", "ろっけん");
        case 8:
          return replaceEnding(reading, "はち", "はっけん");
        case 0:
          if (reading.endsWith("じゅう")) {
            return replaceEnding(reading, "じゅう", "じゅっけん");
          }
          return reading === "ひゃく" ? "ひゃっけん" : `${reading}けん`;
        default:
          return `${reading}けん`;
      }
    case "月":
      return readMonth(value);
    case "日":
      return readDay(value);
    case "時":
      return readHour(value);
    case "円":
      return lastDigit(value) === 4
        ? replaceEnding(reading, "よん", "よえん")
        : `${reading}えん`;
    case "年":
      return lastDigit(value) === 4
        ? replaceEnding(reading, "よん", "よねん")
        : `${reading}ねん`;
    case "枚":
      return `${reading}まい`;
    case "台":
      return `${reading}だい`;
    case "番":
      return `${reading}ばん`;
    case "件":
      return `${reading}けん`;
    case "度":
      return `${reading}ど`;
    case "倍":
      return `${reading}ばい`;
    case "点":
      return `${reading}てん`;
    case "秒":
      return `${reading}びょう`;
    default:
      return undefined;
  }
}

/**
 * Reads a number together with a counter. Only counters whose sound changes
 * are implemented return a reading; unsupported counters return undefined so
 * content authors can supply an explicit reading instead of receiving a wrong
 * guess.
 */
export function readJapaneseCounter(
  value: number,
  counter: string,
): string | undefined {
  if (!Number.isInteger(value) || value < 0) {
    return undefined;
  }
  return readCounterValue(value, counter.replace(/^[〜~]/u, ""));
}
