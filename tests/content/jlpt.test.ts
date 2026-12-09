import { describe, expect, it } from "vitest";
import { loadBuiltinContent } from "../../src/content/builtin";
import { createJlptCollection } from "../../src/content/builtin/jlpt/collection";
import {
  JLPT_LEVELS,
  type JlptLevel,
  jlptCollectionMeta,
} from "../../src/content/builtin/jlpt/meta";
import n1Raw from "../../src/content/builtin/jlpt/n1.json?raw";
import n2Raw from "../../src/content/builtin/jlpt/n2.json?raw";
import n3Raw from "../../src/content/builtin/jlpt/n3.json?raw";
import n4Raw from "../../src/content/builtin/jlpt/n4.json?raw";
import n5Raw from "../../src/content/builtin/jlpt/n5.json?raw";

const RAW_BY_LEVEL: Readonly<Record<JlptLevel, string>> = {
  N1: n1Raw,
  N2: n2Raw,
  N3: n3Raw,
  N4: n4Raw,
  N5: n5Raw,
};

const EXPECTED_COUNTS: Readonly<Record<JlptLevel, number>> = {
  N1: 2171,
  N2: 1291,
  N3: 1251,
  N4: 390,
  N5: 218,
};

interface LegacyCard {
  readonly question: string;
  readonly answer: readonly string[];
  readonly meaning: string;
}

interface LegacyDeck {
  readonly uniqueId: string;
  readonly name: string;
  readonly cards: readonly LegacyCard[];
  readonly [key: string]: unknown;
}

function legacyDeck(level: JlptLevel): LegacyDeck {
  return JSON.parse(RAW_BY_LEVEL[level]) as LegacyDeck;
}

function collectionId(level: JlptLevel): string {
  return `jlpt-${level.toLowerCase()}`;
}

describe("JLPT migration", () => {
  it("accounts for every original card and preserves its fields", async () => {
    const result = await loadBuiltinContent();
    expect(result.failures).toEqual([]);

    let total = 0;
    for (const level of JLPT_LEVELS) {
      const deck = legacyDeck(level);
      const collection = result.registry.get(collectionId(level));
      if (collection === undefined) {
        throw new Error(`Missing migrated collection for ${level}.`);
      }

      expect(collection.items).toHaveLength(EXPECTED_COUNTS[level]);
      expect(collection.metadata).toEqual(
        Object.fromEntries(
          Object.entries(deck).filter(([key]) => key !== "cards"),
        ),
      );

      collection.items.forEach((item, index) => {
        const card = deck.cards[index];
        if (card === undefined) {
          throw new Error(`Missing original ${level} card ${index + 1}.`);
        }
        if (item.type !== "vocabulary") {
          throw new Error(`Item ${item.id} is not a vocabulary item.`);
        }

        expect(item.id).toBe(
          `${level.toLowerCase()}_${String(index + 1).padStart(4, "0")}`,
        );
        expect(item.collectionId).toBe(collection.id);
        expect(item.languageId).toBe("ja");
        expect(item.level).toBe(level);
        expect(item.data.word).toBe(card.question);
        expect(item.data.readings).toEqual(card.answer);
        expect(item.data.meanings).toEqual([card.meaning]);
        expect(item.source).toBe(`truekana:${collection.id}:${item.id}`);
      });

      total += collection.items.length;
    }

    expect(total).toBe(5321);
  });

  it("preserves alternate readings, including multiple readings for one card", async () => {
    const result = await loadBuiltinContent();
    let alternateCards = 0;

    for (const level of JLPT_LEVELS) {
      const deck = legacyDeck(level);
      const collection = result.registry.get(collectionId(level));
      if (collection === undefined) {
        throw new Error(`Missing migrated collection for ${level}.`);
      }

      collection.items.forEach((item, index) => {
        const card = deck.cards[index];
        if (card === undefined || item.type !== "vocabulary") {
          throw new Error(`Missing ${level} card ${index + 1}.`);
        }
        expect(item.data.readings).toEqual(card.answer);
        if (card.answer.length > 1) {
          alternateCards += 1;
        }
      });
    }

    expect(alternateCards).toBe(299);

    const cheek = result.registry.getItem("n1_2171");
    if (cheek === undefined || cheek.type !== "vocabulary") {
      throw new Error("The last N1 card was not migrated.");
    }
    expect(cheek.data.readings).toEqual(["ほお", "ほほ"]);
    expect(cheek.data.meanings).toEqual([
      "cheek (of face), face; mug, surface, surrounding area, cheek; cheeks",
    ]);
  });

  it("generates deterministic, globally unique IDs", () => {
    const ids: string[] = [];

    for (const level of JLPT_LEVELS) {
      const first = createJlptCollection(
        RAW_BY_LEVEL[level],
        level,
        jlptCollectionMeta[level],
      );
      const second = createJlptCollection(
        RAW_BY_LEVEL[level],
        level,
        jlptCollectionMeta[level],
      );

      expect(second.items.map((item) => item.id)).toEqual(
        first.items.map((item) => item.id),
      );
      ids.push(...first.items.map((item) => item.id));
    }

    expect(ids).toHaveLength(5321);
    expect(new Set(ids).size).toBe(5321);
  });

  it.each([
    ["invalid JSON", "{"],
    [
      "a missing cards array",
      JSON.stringify({ uniqueId: "JLPT N5", name: "Test" }),
    ],
    [
      "an empty cards array",
      JSON.stringify({ uniqueId: "JLPT N5", name: "Test", cards: [] }),
    ],
    [
      "a mismatched level",
      JSON.stringify({
        uniqueId: "JLPT N1",
        name: "Test",
        cards: [{ question: "駅", answer: ["えき"], meaning: "station" }],
      }),
    ],
    [
      "a card without a question",
      JSON.stringify({
        uniqueId: "JLPT N5",
        name: "Test",
        cards: [{ answer: ["えき"], meaning: "station" }],
      }),
    ],
    [
      "a card without readings",
      JSON.stringify({
        uniqueId: "JLPT N5",
        name: "Test",
        cards: [{ question: "駅", answer: [], meaning: "station" }],
      }),
    ],
    [
      "a card without a meaning",
      JSON.stringify({
        uniqueId: "JLPT N5",
        name: "Test",
        cards: [{ question: "駅", answer: ["えき"] }],
      }),
    ],
  ])("rejects %s", (_name, raw) => {
    expect(() =>
      createJlptCollection(raw, "N5", jlptCollectionMeta.N5),
    ).toThrow();
  });

  it("rejects a card count that disagrees with the manifest", () => {
    expect(() =>
      createJlptCollection(RAW_BY_LEVEL.N5, "N5", {
        ...jlptCollectionMeta.N5,
        itemCount: 1,
      }),
    ).toThrow(/item count/i);
  });
});
