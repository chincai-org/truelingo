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

describe("removed legacy deck format", () => {
  it("rejects the legacy deck shape with a format error", () => {
    const issues = issuesOf(() =>
      parseCollectionFile({
        uniqueId: "JLPT N5",
        name: "JLPT N5 Reading Quiz",
        cards: [{ question: "駅", answer: ["えき"], meaning: "station" }],
      }),
    );

    expect(issues.some((issue) => issue.includes("File.format"))).toBe(true);
  });
});
