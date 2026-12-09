import type {
  ContentCollection,
  ContentManifestEntry,
  VocabularyLearningItem,
} from "../../types";
import type { JlptLevel } from "./meta";

interface LegacyCard {
  readonly question: string;
  readonly answer: readonly string[];
  readonly meaning: string;
}

interface LegacyDeck {
  readonly uniqueId: string;
  readonly name: string;
  readonly cards: readonly LegacyCard[];
  readonly metadata: Readonly<Record<string, unknown>>;
}

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredText(record: RecordValue, key: string, label: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label}.${key} must be a non-empty string.`);
  }
  return value;
}

function parseDeck(raw: string, level: JlptLevel): LegacyDeck {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(`Could not parse the JLPT ${level} JSON data.`);
  }

  if (!isRecord(value)) {
    throw new Error(`JLPT ${level} data must be an object.`);
  }

  const uniqueId = requiredText(value, "uniqueId", `JLPT ${level}`);
  if (uniqueId !== `JLPT ${level}`) {
    throw new Error(
      `JLPT ${level} data declares "${uniqueId}" instead of "JLPT ${level}".`,
    );
  }
  requiredText(value, "name", `JLPT ${level}`);

  const rawCards = value.cards;
  if (!Array.isArray(rawCards) || rawCards.length === 0) {
    throw new Error(`JLPT ${level} data must contain at least one card.`);
  }

  const cards = rawCards.map((card, index): LegacyCard => {
    const label = `JLPT ${level} card ${index + 1}`;
    if (!isRecord(card)) {
      throw new Error(`${label} must be an object.`);
    }

    const question = requiredText(card, "question", label);
    const meaning = requiredText(card, "meaning", label);
    const rawAnswer = card.answer;
    if (!Array.isArray(rawAnswer) || rawAnswer.length === 0) {
      throw new Error(`${label}.answer must contain at least one reading.`);
    }
    const answer = rawAnswer.map((reading, readingIndex) => {
      if (typeof reading !== "string" || reading.trim().length === 0) {
        throw new Error(
          `${label}.answer[${readingIndex}] must be a non-empty string.`,
        );
      }
      return reading;
    });

    return { question, answer, meaning };
  });

  const metadata = Object.fromEntries(
    Object.entries(value).filter(([key]) => key !== "cards"),
  );

  return {
    uniqueId,
    name: requiredText(value, "name", `JLPT ${level}`),
    cards,
    metadata,
  };
}

/**
 * Converts one original TrueKana JLPT deck into a content collection. Card IDs
 * match the original `${level}_${position}` IDs so migrated progress can keep
 * referencing them. The original deck fields are retained in `metadata`.
 */
export function createJlptCollection(
  raw: string,
  level: JlptLevel,
  entry: ContentManifestEntry,
): ContentCollection<VocabularyLearningItem> {
  if (entry.category !== "vocabulary") {
    throw new Error(`JLPT ${level} must use the vocabulary category.`);
  }

  const deck = parseDeck(raw, level);
  if (entry.itemCount !== undefined && entry.itemCount !== deck.cards.length) {
    throw new Error(
      `JLPT ${level} item count ${deck.cards.length} does not match the manifest item count ${entry.itemCount}.`,
    );
  }

  const items = deck.cards.map((card, index): VocabularyLearningItem => {
    const cardId = `${level.toLowerCase()}_${String(index + 1).padStart(4, "0")}`;
    const primaryReading = card.answer[0];
    if (primaryReading === undefined) {
      throw new Error(`JLPT ${level} card ${index + 1} has no reading.`);
    }

    return {
      id: cardId,
      languageId: entry.languageId,
      type: "vocabulary",
      collectionId: entry.id,
      tags: ["jlpt", level.toLowerCase(), "reading"],
      level,
      source: `truekana:${entry.id}:${cardId}`,
      data: {
        word: card.question,
        reading: primaryReading,
        readings: card.answer,
        meanings: [card.meaning],
      },
    };
  });

  return {
    id: entry.id,
    languageId: entry.languageId,
    category: entry.category,
    name: entry.name,
    ...(entry.description === undefined
      ? {}
      : { description: entry.description }),
    source: "builtin",
    version: entry.version,
    attribution: "Migrated from the original TrueKana JLPT dataset.",
    metadata: deck.metadata,
    items,
  };
}
