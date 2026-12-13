import { describe, expect, it } from "vitest";
import type { AppContext } from "../../src/app-context";
import { createContentRegistry } from "../../src/content/registry";
import type {
  ContentCollection,
  SentenceLearningItem,
} from "../../src/content/types";
import { createRoutes } from "../../src/routes";

function fakeContext(
  options: { readonly studySetIds?: readonly string[] } = {},
): {
  readonly context: AppContext;
  readonly ensuredLanguage: string[];
  readonly ensuredCollections: string[];
} {
  const ensuredLanguage: string[] = [];
  const ensuredCollections: string[] = [];
  const context = {
    language: { id: "ru" },
    content: createContentRegistry(),
    contentStore: {
      ensureLanguage: async (languageId: string) => {
        ensuredLanguage.push(languageId);
      },
      ensure: async (collectionId: string) => {
        ensuredCollections.push(collectionId);
      },
    },
    study: {
      get: async (studySetId: string) =>
        options.studySetIds?.includes(studySetId) === true
          ? { collectionIds: ["ja-kana", "ru-core"] }
          : undefined,
    },
  } as unknown as AppContext;
  return { context, ensuredLanguage, ensuredCollections };
}

async function prepareStudyRoute(
  context: AppContext,
  routeId: string,
  studySetId: string,
): Promise<void> {
  const route = createRoutes(context).find((entry) => entry.id === routeId);
  if (route?.prepare === undefined) {
    throw new Error(`Route "${routeId}" has no prepare step.`);
  }
  await route.prepare({
    path: `/study/${studySetId}/edit`,
    params: { studySetId },
    query: new URLSearchParams(),
  });
}

describe("study route preparation", () => {
  it("loads every collection in the set, including another language", async () => {
    const { context, ensuredLanguage, ensuredCollections } = fakeContext({
      studySetIds: ["set-1"],
    });

    await prepareStudyRoute(context, "study-set-edit", "set-1");

    expect(ensuredLanguage).toEqual(["ru"]);
    expect([...ensuredCollections].sort()).toEqual(["ja-kana", "ru-core"]);
  });

  it("does not try to preload a study set that no longer exists", async () => {
    const { context, ensuredLanguage, ensuredCollections } = fakeContext();

    await prepareStudyRoute(context, "study-set-session", "gone");

    expect(ensuredLanguage).toEqual(["ru"]);
    expect(ensuredCollections).toEqual([]);
  });
});

describe("library item route preparation", () => {
  it("loads the item's language when related items are not loaded", async () => {
    const ensuredLanguage: string[] = [];
    const content = createContentRegistry();
    const item: SentenceLearningItem = {
      id: "ja:sentence:test:0001",
      languageId: "ja",
      type: "sentence",
      collectionId: "ja-sentences-test",
      tags: [],
      relatedItemIds: ["ja:grammar:test:0001"],
      data: { text: "水を飲みます。", translation: "I drink water." },
    };
    const collection: ContentCollection<SentenceLearningItem> = {
      id: "ja-sentences-test",
      languageId: "ja",
      category: "sentence",
      name: "Test sentences",
      source: "builtin",
      version: "1.0.0",
      items: [item],
    };
    const context = {
      language: { id: "ru" },
      content,
      contentStore: {
        ensure: async (collectionId: string) => {
          if (collectionId === collection.id) {
            content.register(collection);
          }
        },
        ensureLanguage: async (languageId: string) => {
          ensuredLanguage.push(languageId);
        },
      },
    } as unknown as AppContext;
    const route = createRoutes(context).find(
      (entry) => entry.id === "library-item",
    );
    if (route?.prepare === undefined) {
      throw new Error("library-item has no prepare step.");
    }

    await route.prepare({
      path: `/library/${collection.id}/item/${item.id}`,
      params: { collectionId: collection.id, itemId: item.id },
      query: new URLSearchParams(),
    });

    expect(ensuredLanguage).toEqual(["ja"]);
  });
});
