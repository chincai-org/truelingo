import { describe, expect, it } from "vitest";
import {
  CONTENT_MANIFEST_VERSION,
  type ContentCategory,
  type ContentManifest,
  type ContentManifestEntry,
} from "../../src/content/types";
import {
  type ContentIssue,
  ContentValidationError,
  isSafeContentPath,
  validateCollection,
  validateManifest,
  validateRelatedItemReferences,
} from "../../src/content/validation";

function entry(
  overrides: Partial<ContentManifestEntry> = {},
): ContentManifestEntry {
  return {
    id: "ja-kana-hiragana-vowels",
    languageId: "ja",
    category: "kana",
    name: "Hiragana Vowels",
    version: "1.0.0",
    contentPath: "builtin/hiragana-vowels",
    itemCount: 1,
    ...overrides,
  };
}

function manifest(entries: readonly ContentManifestEntry[]): ContentManifest {
  return { version: CONTENT_MANIFEST_VERSION, collections: entries };
}

function kanaCollection(overrides: Record<string, unknown> = {}) {
  return {
    id: "ja-kana-hiragana-vowels",
    languageId: "ja",
    category: "kana",
    name: "Hiragana Vowels",
    source: "builtin",
    version: "1.0.0",
    items: [
      {
        id: "ja:kana:hiragana:vowel:0001",
        languageId: "ja",
        type: "kana",
        collectionId: "ja-kana-hiragana-vowels",
        tags: ["hiragana"],
        level: "beginner",
        data: { character: "あ", romaji: ["a"], script: "hiragana" },
      },
    ],
    ...overrides,
  };
}

function firstItem() {
  const item = kanaCollection().items[0];
  if (item === undefined) {
    throw new Error("The kana fixture is missing its item.");
  }
  return item;
}

function issuesOf(action: () => void): readonly ContentIssue[] {
  try {
    action();
  } catch (error) {
    if (error instanceof ContentValidationError) {
      return error.issues;
    }
    throw error;
  }
  throw new Error("Expected validation to fail.");
}

describe("content manifest validation", () => {
  it("accepts a valid manifest", () => {
    const parsed = validateManifest(manifest([entry()]));

    expect(parsed.version).toBe(CONTENT_MANIFEST_VERSION);
    expect(parsed.collections).toEqual([entry()]);
  });

  it("carries a graded deck level through the manifest", () => {
    const parsed = validateManifest(
      manifest([
        entry({ level: "A1" }),
        entry({ id: "other", contentPath: "builtin/other" }),
      ]),
    );

    expect(parsed.collections[0]?.level).toBe("A1");
    expect(parsed.collections[1]?.level).toBeUndefined();
  });

  it("rejects an unsupported manifest version", () => {
    const issues = issuesOf(() =>
      validateManifest({ ...manifest([entry()]), version: 99 }),
    );

    expect(issues[0]?.path).toBe("Manifest.version");
  });

  it("rejects an empty manifest", () => {
    const issues = issuesOf(() => validateManifest(manifest([])));

    expect(issues.some((issue) => issue.path === "Manifest.collections")).toBe(
      true,
    );
  });

  it("rejects duplicate collection IDs and content paths", () => {
    const issues = issuesOf(() =>
      validateManifest(
        manifest([
          entry(),
          entry({ contentPath: "builtin/other" }),
          entry({ id: "other" }),
        ]),
      ),
    );

    expect(issues.some((issue) => issue.message.includes("duplicated"))).toBe(
      true,
    );
  });

  it.each([
    "../secret.json",
    "/absolute.json",
    "nested\\windows.json",
    "https://example.com/content.json",
    "nested//empty.json",
    "%2e%2e%2fsecret.json",
    "%252e%252e%252fsecret.json",
    "nested%2Fempty.json",
    "nested%5Cwindows.json",
    "nested%00empty.json",
    "bad%",
  ])("rejects unsafe content path %s", (contentPath) => {
    expect(isSafeContentPath(contentPath)).toBe(false);
    const issues = issuesOf(() =>
      validateManifest(manifest([entry({ contentPath })])),
    );

    expect(issues.some((issue) => issue.path.endsWith("contentPath"))).toBe(
      true,
    );
  });

  it("rejects invalid categories and item counts", () => {
    const issues = issuesOf(() =>
      validateManifest(
        manifest([
          entry({
            category: "unknown" as ContentManifestEntry["category"],
            itemCount: -1,
          }),
        ]),
      ),
    );

    expect(issues.some((issue) => issue.path.endsWith("category"))).toBe(true);
    expect(issues.some((issue) => issue.path.endsWith("itemCount"))).toBe(true);
  });
});

describe("content collection validation", () => {
  it("accepts every category-specific item type in a matching collection", () => {
    const cases: readonly { category: ContentCategory; data: unknown }[] = [
      { category: "kana", data: firstItem().data },
      {
        category: "kanji",
        data: {
          character: "駅",
          onyomi: ["エキ"],
          kunyomi: [],
          meanings: ["station"],
          strokeCount: 14,
        },
      },
      {
        category: "vocabulary",
        data: {
          word: "学生",
          reading: "がくせい",
          readings: ["がくせい"],
          meanings: ["student"],
          partOfSpeech: ["noun"],
          examples: [
            {
              text: "私は学生です。",
              reading: "わたしはがくせいです。",
              translation: "I am a student.",
            },
          ],
        },
      },
      {
        category: "grammar",
        data: {
          pattern: "N は N です",
          meaning: "A is B",
          explanation: "は marks the topic.",
          comparison: "が marks the subject.",
          examples: [
            {
              text: "私は学生です。",
              translation: "I am a student.",
            },
          ],
          cloze: { text: "私___学生です。", answer: "は" },
        },
      },
      {
        category: "conjugation",
        data: {
          dictionaryForm: "書く",
          reading: "かく",
          meanings: ["to write"],
          wordClass: "godan",
          form: "te",
          formLabel: "Te-form",
          value: "書いて",
          valueReading: "かいて",
          examples: [
            {
              text: "手紙を書いてください。",
              translation: "Please write a letter.",
            },
          ],
        },
      },
      {
        category: "counter",
        data: {
          value: 3,
          counter: "本",
          reading: "さんぼん",
          numberReading: "さん",
          meanings: ["three long objects"],
          usage: "Used for long, thin objects.",
        },
      },
      {
        category: "sentence",
        data: {
          text: "私は学生です。",
          reading: "わたしはがくせいです。",
          furigana: "私[わたし]は学生[がくせい]です。",
          translation: "I am a student.",
          notes: "Polite copula.",
          tokens: ["私", "は", "学生", "です", "。"],
          blank: { text: "私は学生___。", answer: "です" },
        },
      },
      {
        category: "reading",
        data: {
          title: "田中さんの一日",
          text: "田中さんは毎朝七時に起きます。",
          reading: "たなかさんはまいあさしちじにおきます。",
          furigana:
            "田中[たなか]さんは毎朝[まいあさ]七時[しちじ]に起[お]きます。",
          translation: "Tanaka gets up at seven every morning.",
          question: {
            prompt: "田中さんは何時に起きますか。",
            choices: ["六時", "七時", "八時"],
            answerIndex: 1,
            explanation: "The passage says 七時.",
          },
        },
      },
      {
        category: "custom",
        data: { prompt: "Anything", answer: 42 },
      },
    ];

    for (const [index, testCase] of cases.entries()) {
      const collectionId = `test-${testCase.category}`;
      const collection = {
        ...kanaCollection(),
        id: collectionId,
        category: testCase.category,
        name: `Test ${testCase.category}`,
        items: [
          {
            id: `test-item-${index}`,
            languageId: "ja",
            type: testCase.category,
            collectionId,
            tags: [],
            data: testCase.data,
          },
        ],
      };

      expect(validateCollection(collection).items).toHaveLength(1);
    }
  });

  it("rejects an item type that does not match the collection category", () => {
    const base = kanaCollection();
    const issues = issuesOf(() =>
      validateCollection({
        ...base,
        items: [
          {
            id: "ja:kanji:0001",
            languageId: "ja",
            type: "kanji",
            collectionId: base.id,
            tags: [],
            data: {
              character: "駅",
              onyomi: ["エキ"],
              kunyomi: [],
              meanings: ["station"],
            },
          },
        ],
      }),
    );

    expect(issues.some((issue) => issue.path.endsWith(".type"))).toBe(true);
  });

  it("rejects duplicate item IDs inside a collection", () => {
    const base = kanaCollection();
    const item = base.items[0];
    const issues = issuesOf(() =>
      validateCollection({ ...base, items: [item, item] }),
    );

    expect(issues.some((issue) => issue.message.includes("duplicated"))).toBe(
      true,
    );
  });

  it("rejects items from another collection or language", () => {
    const base = kanaCollection();
    const item = base.items[0];
    const issues = issuesOf(() =>
      validateCollection({
        ...base,
        items: [{ ...item, collectionId: "other", languageId: "fr" }],
      }),
    );

    expect(issues.some((issue) => issue.path.endsWith("collectionId"))).toBe(
      true,
    );
    expect(issues.some((issue) => issue.path.endsWith("languageId"))).toBe(
      true,
    );
  });

  it.each([
    {
      name: "missing kana character",
      item: {
        ...firstItem(),
        data: { romaji: ["a"], script: "hiragana" },
      },
      path: "data.character",
    },
    {
      name: "empty kana romaji",
      item: {
        ...firstItem(),
        data: { character: "あ", romaji: [], script: "hiragana" },
      },
      path: "data.romaji",
    },
    {
      name: "invalid kana script",
      item: {
        ...firstItem(),
        data: { character: "あ", romaji: ["a"], script: "latin" },
      },
      path: "data.script",
    },
    {
      name: "missing vocabulary meanings",
      item: {
        ...firstItem(),
        type: "vocabulary",
        data: { word: "学生" },
      },
      path: "data.meanings",
    },
    {
      name: "missing kanji meanings",
      item: {
        ...firstItem(),
        type: "kanji",
        data: { character: "駅", onyomi: ["エキ"], kunyomi: [] },
      },
      path: "data.meanings",
    },
    {
      name: "missing grammar meaning",
      item: {
        ...firstItem(),
        type: "grammar",
        data: { pattern: "N は N です" },
      },
      path: "data.meaning",
    },
    {
      name: "missing sentence translation",
      item: {
        ...firstItem(),
        type: "sentence",
        data: { text: "私は学生です。" },
      },
      path: "data.translation",
    },
    {
      name: "invalid vocabulary readings",
      item: {
        ...firstItem(),
        type: "vocabulary",
        data: { word: "学生", readings: "がくせい", meanings: ["student"] },
      },
      path: "data.readings",
    },
    {
      name: "invalid kana group",
      item: {
        ...firstItem(),
        data: { ...firstItem().data, group: "unknown" },
      },
      path: "data.group",
    },
    {
      name: "missing conjugation value",
      item: {
        ...firstItem(),
        type: "conjugation",
        data: {
          dictionaryForm: "書く",
          reading: "かく",
          meanings: ["to write"],
          wordClass: "godan",
          form: "te",
          formLabel: "Te-form",
        },
      },
      path: "data.value",
    },
    {
      name: "invalid conjugation word class",
      item: {
        ...firstItem(),
        type: "conjugation",
        data: {
          dictionaryForm: "書く",
          reading: "かく",
          meanings: ["to write"],
          wordClass: "unknown",
          form: "te",
          formLabel: "Te-form",
          value: "書いて",
        },
      },
      path: "data.wordClass",
    },
    {
      name: "missing counter value",
      item: {
        ...firstItem(),
        type: "counter",
        data: { reading: "さんぼん", meanings: ["three long objects"] },
      },
      path: "data.value",
    },
    {
      name: "missing reading question",
      item: {
        ...firstItem(),
        type: "reading",
        data: {
          title: "Passage",
          text: "田中さんは毎朝七時に起きます。",
          translation: "Tanaka gets up at seven.",
        },
      },
      path: "data.question",
    },
    {
      name: "reading answer index out of range",
      item: {
        ...firstItem(),
        type: "reading",
        data: {
          title: "Passage",
          text: "田中さんは毎朝七時に起きます。",
          translation: "Tanaka gets up at seven.",
          question: {
            prompt: "何時ですか。",
            choices: ["六時", "七時"],
            answerIndex: 2,
          },
        },
      },
      path: "data.question.answerIndex",
    },
    {
      name: "invalid custom data",
      item: {
        ...firstItem(),
        type: "custom",
        data: { nested: [undefined] },
      },
      path: "data",
    },
  ])("rejects $name", ({ item, path }) => {
    const issues = issuesOf(() =>
      validateCollection({
        ...kanaCollection(),
        items: [item],
      }),
    );

    expect(issues.some((issue) => issue.path.endsWith(path))).toBe(true);
  });

  it("reports a missing counter value only once", () => {
    const item = {
      ...firstItem(),
      type: "counter",
      data: { reading: "さんぼん", meanings: ["three long objects"] },
    };
    const issues = issuesOf(() =>
      validateCollection({ ...kanaCollection(), items: [item] }),
    );

    expect(
      issues.filter((issue) => issue.path.endsWith("data.value")),
    ).toHaveLength(1);
  });

  it("rejects unsafe media references", () => {
    const base = kanaCollection();
    const item = base.items[0];
    const issues = issuesOf(() =>
      validateCollection({
        ...base,
        items: [
          {
            ...item,
            media: [{ path: "../secret.mp3", kind: "audio" }],
          },
        ],
      }),
    );

    expect(issues.some((issue) => issue.path.includes("media"))).toBe(true);
  });

  it("rejects media references that are not installed", () => {
    const base = kanaCollection();
    const item = base.items[0];
    const issues = issuesOf(() =>
      validateCollection(
        {
          ...base,
          items: [
            {
              ...item,
              media: [{ path: "audio/a.mp3", kind: "audio" }],
            },
          ],
        },
        { knownMediaPaths: new Set(["audio/b.mp3"]) },
      ),
    );

    expect(
      issues.some((issue) => issue.message.includes("missing media")),
    ).toBe(true);
  });

  it("rejects media whose kind does not match its extension", () => {
    const base = kanaCollection();
    const item = base.items[0];
    const issues = issuesOf(() =>
      validateCollection({
        ...base,
        items: [
          {
            ...item,
            media: [{ path: "media/brand-mark.svg", kind: "audio" }],
          },
        ],
      }),
    );

    expect(issues.some((issue) => issue.message.includes("audio file"))).toBe(
      true,
    );
  });

  it("rejects an image without alt text", () => {
    const base = kanaCollection();
    const item = base.items[0];
    const issues = issuesOf(() =>
      validateCollection({
        ...base,
        items: [
          {
            ...item,
            media: [{ path: "media/image.svg", kind: "image" }],
          },
        ],
      }),
    );

    expect(issues.some((issue) => issue.path.endsWith(".alt"))).toBe(true);
  });

  it("rejects a MIME type that does not match its kind", () => {
    const base = kanaCollection();
    const item = base.items[0];
    const issues = issuesOf(() =>
      validateCollection({
        ...base,
        items: [
          {
            ...item,
            media: [
              {
                path: "media/audio.mp3",
                kind: "audio",
                mimeType: "text/plain",
              },
            ],
          },
        ],
      }),
    );

    expect(issues.some((issue) => issue.path.endsWith(".mimeType"))).toBe(true);
  });

  it("rejects a collection that does not match its manifest entry", () => {
    const issues = issuesOf(() =>
      validateCollection(kanaCollection(), {
        manifestEntry: entry({
          id: "other",
          name: "Other",
          description: "Other description",
          category: "kanji",
          version: "2.0.0",
          itemCount: 9,
        }),
      }),
    );

    expect(issues.some((issue) => issue.path === "Collection.id")).toBe(true);
    expect(issues.some((issue) => issue.path === "Collection.name")).toBe(true);
    expect(
      issues.some((issue) => issue.path === "Collection.description"),
    ).toBe(true);
    expect(issues.some((issue) => issue.path === "Collection.category")).toBe(
      true,
    );
    expect(issues.some((issue) => issue.path === "Collection.version")).toBe(
      true,
    );
    expect(issues.some((issue) => issue.path === "Collection.items")).toBe(
      true,
    );
  });

  it("preserves valid collection metadata", () => {
    const metadata = {
      sourceDeck: "JLPT N5",
      instructions: "Type the reading!",
      answerStrategy: "KANA",
    };
    const collection = validateCollection({
      ...kanaCollection(),
      metadata,
    });

    expect(collection.metadata).toEqual(metadata);
  });

  it("rejects collection metadata that is not a JSON object", () => {
    const issues = issuesOf(() =>
      validateCollection({
        ...kanaCollection(),
        metadata: ["not", "an", "object"],
      }),
    );

    expect(issues.some((issue) => issue.path === "Collection.metadata")).toBe(
      true,
    );
  });

  it("accepts alternate vocabulary readings", () => {
    const base = kanaCollection();
    const collection = validateCollection({
      ...base,
      category: "vocabulary",
      items: [
        {
          id: "ja:vocabulary:0001",
          languageId: "ja",
          type: "vocabulary",
          collectionId: base.id,
          tags: [],
          data: {
            word: "頬",
            readings: ["ほお", "ほほ"],
            meanings: ["cheek"],
          },
        },
      ],
    });

    const item = collection.items[0];
    if (item === undefined || item.type !== "vocabulary") {
      throw new Error("The vocabulary fixture is missing its item.");
    }
    expect(item.data.readings).toEqual(["ほお", "ほほ"]);
  });

  it("accepts language-neutral vocabulary examples", () => {
    const base = {
      ...kanaCollection(),
      languageId: "ru",
      category: "vocabulary" as const,
    };
    const collection = validateCollection({
      ...base,
      category: "vocabulary",
      items: [
        {
          id: "ru:vocabulary:0001",
          languageId: "ru",
          type: "vocabulary",
          collectionId: base.id,
          tags: [],
          data: {
            word: "А",
            meanings: ["a"],
            examples: [{ word: "а", translation: "А lowercase" }],
          },
        },
      ],
    });

    const item = collection.items[0];
    if (item === undefined || item.type !== "vocabulary") {
      throw new Error("The vocabulary fixture is missing its item.");
    }
    expect(item.data.examples).toEqual([
      { word: "а", translation: "А lowercase" },
    ]);
  });

  it("accepts language-neutral grammar examples", () => {
    const base = {
      ...kanaCollection(),
      languageId: "ru",
      category: "grammar" as const,
    };
    const collection = validateCollection({
      ...base,
      category: "grammar",
      items: [
        {
          id: "ru:grammar:0001",
          languageId: "ru",
          type: "grammar",
          collectionId: base.id,
          tags: [],
          data: {
            pattern: "consonant = masculine",
            meaning: "Masculine nouns",
            examples: [
              { text: "Это мой брат.", translation: "This is my brother." },
            ],
            cloze: { text: "Это мой ___.", answer: "брат" },
          },
        },
      ],
    });

    const item = collection.items[0];
    if (item === undefined || item.type !== "grammar") {
      throw new Error("The grammar fixture is missing its item.");
    }
    expect(item.data.examples).toEqual([
      { text: "Это мой брат.", translation: "This is my brother." },
    ]);
  });

  it("rejects a grammar example with no example text", () => {
    const base = {
      ...kanaCollection(),
      languageId: "ru",
      category: "grammar" as const,
    };
    const issues = issuesOf(() =>
      validateCollection({
        ...base,
        category: "grammar",
        items: [
          {
            id: "ru:grammar:0002",
            languageId: "ru",
            type: "grammar",
            collectionId: base.id,
            tags: [],
            data: {
              pattern: "consonant = masculine",
              meaning: "Masculine nouns",
              examples: [{ translation: "This is my brother." }],
            },
          },
        ],
      }),
    );

    expect(issues.some((issue) => issue.path.endsWith("examples[0]"))).toBe(
      true,
    );
  });

  it("rejects a vocabulary example with no example text", () => {
    const base = {
      ...kanaCollection(),
      languageId: "ru",
      category: "vocabulary" as const,
    };
    const issues = issuesOf(() =>
      validateCollection({
        ...base,
        category: "vocabulary",
        items: [
          {
            id: "ru:vocabulary:0002",
            languageId: "ru",
            type: "vocabulary",
            collectionId: base.id,
            tags: [],
            data: {
              word: "Б",
              meanings: ["b"],
              examples: [{ translation: "Б lowercase" }],
            },
          },
        ],
      }),
    );

    expect(issues.some((issue) => issue.path.endsWith("examples[0]"))).toBe(
      true,
    );
  });

  it("rejects an empty collection", () => {
    const issues = issuesOf(() =>
      validateCollection({ ...kanaCollection(), items: [] }),
    );

    expect(issues.some((issue) => issue.path === "Collection.items")).toBe(
      true,
    );
  });
});

describe("related item references", () => {
  function relatedCollection() {
    const base = kanaCollection();
    return validateCollection({
      ...base,
      items: [
        {
          ...firstItem(),
          relatedItemIds: ["ja:kana:hiragana:vowel:0002"],
        },
        {
          ...firstItem(),
          id: "ja:kana:hiragana:vowel:0002",
          data: { character: "い", romaji: ["i"], script: "hiragana" },
          relatedItemIds: ["ja:kana:hiragana:vowel:0001"],
        },
      ],
    });
  }

  it("accepts references to known items", () => {
    const collection = relatedCollection();
    const known = new Set(collection.items.map((item) => item.id));

    expect(() =>
      validateRelatedItemReferences(collection, known),
    ).not.toThrow();
  });

  it("rejects unknown, self, and duplicate references", () => {
    const collection = relatedCollection();
    const [first] = collection.items;
    if (first === undefined) {
      throw new Error("The related-item fixture is missing its first item.");
    }

    const issues = issuesOf(() =>
      validateRelatedItemReferences(
        {
          ...collection,
          items: [
            {
              ...first,
              relatedItemIds: [first.id, "missing", "missing"],
            },
          ],
        },
        new Set([first.id]),
      ),
    );

    expect(issues.some((issue) => issue.message.includes("itself"))).toBe(true);
    expect(issues.some((issue) => issue.message.includes("unknown"))).toBe(
      true,
    );
    expect(issues.some((issue) => issue.message.includes("duplicated"))).toBe(
      true,
    );
  });
});

describe("content ID safety", () => {
  it("rejects collection and item IDs that are unsafe storage keys", () => {
    const base = kanaCollection();
    const item = base.items[0];

    const collectionIssues = issuesOf(() =>
      validateCollection({ ...base, id: "../escape" }),
    );
    expect(
      collectionIssues.some((issue) => issue.path === "Collection.id"),
    ).toBe(true);

    const itemIssues = issuesOf(() =>
      validateCollection({
        ...base,
        items: [{ ...item, id: "bad id with spaces" }],
      }),
    );
    expect(itemIssues.some((issue) => issue.path.endsWith(".id"))).toBe(true);
  });

  it("accepts the colon-separated IDs used by built-in content", () => {
    expect(validateCollection(kanaCollection()).id).toBe(
      "ja-kana-hiragana-vowels",
    );
  });
});
