import { describe, expect, it } from "vitest";
import {
  COLLECTION_FILE_FORMAT,
  COLLECTION_FILE_VERSION,
  ContentImportError,
  parseCollectionFile,
  parseCollectionText,
  serializeCollectionFile,
} from "../../src/content/import/format";
import type { ContentCollection } from "../../src/content/types";

function nativeCollection(): ContentCollection {
  return {
    id: "custom-vocabulary",
    languageId: "ja",
    category: "vocabulary",
    name: "Custom vocabulary",
    source: "imported",
    version: "1.0.0",
    license: "CC-BY-4.0",
    items: [
      {
        id: "custom-vocabulary:0001",
        languageId: "ja",
        type: "vocabulary",
        collectionId: "custom-vocabulary",
        tags: ["custom"],
        data: {
          word: "猫",
          reading: "ねこ",
          readings: ["ねこ"],
          meanings: ["cat"],
        },
      },
    ],
  };
}

function issuesOf(action: () => unknown): readonly string[] {
  try {
    action();
  } catch (error) {
    if (error instanceof ContentImportError) {
      return error.issues.map((issue) => `${issue.path}: ${issue.message}`);
    }
    throw error;
  }
  throw new Error("Expected the import to fail.");
}

describe("native JSON collections", () => {
  it("serializes and parses a versioned envelope", () => {
    const text = serializeCollectionFile(nativeCollection());
    const parsed = parseCollectionText(text);
    const envelope = JSON.parse(text) as {
      format: string;
      formatVersion: number;
    };

    expect(envelope.format).toBe(COLLECTION_FILE_FORMAT);
    expect(envelope.formatVersion).toBe(COLLECTION_FILE_VERSION);
    expect(parsed).toEqual(nativeCollection());
  });

  it("accepts a bare collection object", () => {
    expect(parseCollectionFile(nativeCollection()).id).toBe(
      "custom-vocabulary",
    );
  });

  it("normalizes the source to imported", () => {
    const parsed = parseCollectionFile({
      ...nativeCollection(),
      source: "builtin",
    });

    expect(parsed.source).toBe("imported");
  });

  it("rejects an unsupported format version", () => {
    const issues = issuesOf(() =>
      parseCollectionFile({
        format: COLLECTION_FILE_FORMAT,
        formatVersion: 99,
        collection: nativeCollection(),
      }),
    );

    expect(issues.some((issue) => issue.includes("formatVersion"))).toBe(true);
  });

  it("rejects invalid JSON text", () => {
    const issues = issuesOf(() => parseCollectionText("{not json"));

    expect(issues[0]).toContain("not valid JSON");
  });

  it("rejects media references in a single JSON file", () => {
    const collection = nativeCollection();
    const [item] = collection.items;
    if (item === undefined) {
      throw new Error("Fixture is missing its item.");
    }
    const issues = issuesOf(() =>
      parseCollectionFile({
        ...collection,
        items: [
          {
            ...item,
            media: [{ path: "media/cat.mp3", kind: "audio" }],
          },
        ],
      }),
    );

    expect(issues.some((issue) => issue.includes("missing media"))).toBe(true);
  });

  it("rejects unsafe collection IDs", () => {
    const issues = issuesOf(() =>
      parseCollectionFile({ ...nativeCollection(), id: "../bad" }),
    );

    expect(issues.some((issue) => issue.includes("safe content ID"))).toBe(
      true,
    );
  });
});

describe("legacy TrueKana decks", () => {
  it("converts cards without losing alternate readings", () => {
    const parsed = parseCollectionFile({
      uniqueId: "JLPT N5",
      name: "JLPT N5 Reading Quiz",
      answerCompareStrategy: "CONVERT_KANA",
      cards: [
        {
          question: "後",
          answer: ["あと", "ご", "のち"],
          meaning: "afterwards",
        },
        { question: "駅", answer: "えき", meaning: "station" },
      ],
    });

    expect(parsed.category).toBe("vocabulary");
    expect(parsed.source).toBe("imported");
    expect(parsed.id).toMatch(/^truekana-/);
    expect(parsed.metadata).toMatchObject({
      answerCompareStrategy: "CONVERT_KANA",
    });
    expect(parsed.items).toHaveLength(2);
    expect(parsed.items[0]?.level).toBe("N5");
    expect(parsed.items[0]?.data).toMatchObject({
      word: "後",
      reading: "あと",
      readings: ["あと", "ご", "のち"],
      meanings: ["afterwards"],
    });
  });

  it("produces stable IDs for the same deck", () => {
    const deck = {
      uniqueId: "JLPT N5",
      name: "JLPT N5",
      cards: [{ question: "駅", answer: ["えき"], meaning: "station" }],
    };

    const first = parseCollectionFile(deck);
    const second = parseCollectionFile(deck);

    expect(second.id).toBe(first.id);
    expect(second.items[0]?.id).toBe(first.items[0]?.id);
  });

  it("rejects a deck without cards", () => {
    const issues = issuesOf(() =>
      parseCollectionFile({ uniqueId: "Empty", name: "Empty", cards: [] }),
    );

    expect(issues.some((issue) => issue.includes("cards"))).toBe(true);
  });
});
