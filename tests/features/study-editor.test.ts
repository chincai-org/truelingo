import { describe, expect, it } from "vitest";
import {
  type ContentRegistry,
  createContentRegistry,
} from "../../src/content/registry";
import type {
  ContentCollection,
  VocabularyLearningItem,
} from "../../src/content/types";
import { studySetCollections } from "../../src/features/study/editor";

function vocabularyCollection(
  id: string,
  languageId: string,
  word: string,
): ContentCollection<VocabularyLearningItem> {
  return {
    id,
    languageId,
    category: "vocabulary",
    name: id,
    source: "builtin",
    version: "1.0.0",
    items: [
      {
        id: `${id}:0001`,
        languageId,
        type: "vocabulary",
        collectionId: id,
        tags: [],
        data: { word, meanings: ["meaning"] },
      },
    ],
  };
}

function registry(): ContentRegistry {
  const content = createContentRegistry();
  content.register(vocabularyCollection("ja-vocabulary", "ja", "水"));
  content.register(vocabularyCollection("ru-vocabulary", "ru", "вода"));
  return content;
}

describe("study set editor collections", () => {
  it("shows the active language collections for a new set", () => {
    expect(
      studySetCollections(registry(), "ru").map((collection) => collection.id),
    ).toEqual(["ru-vocabulary"]);
  });

  it("keeps a collection from another language visible while editing", () => {
    expect(
      studySetCollections(registry(), "ru", [
        "ja-vocabulary",
        "ru-vocabulary",
      ]).map((collection) => collection.id),
    ).toEqual(["ru-vocabulary", "ja-vocabulary"]);
  });

  it("ignores a selected collection that is no longer installed", () => {
    expect(
      studySetCollections(registry(), "ru", ["missing"]).map(
        (collection) => collection.id,
      ),
    ).toEqual(["ru-vocabulary"]);
  });
});
