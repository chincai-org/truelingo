import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadBuiltinContent } from "../../src/content/builtin";
import { builtinContentManifest } from "../../src/content/builtin/manifest";
import {
  collectionLevel,
  JLPT_LEVELS,
  jlptLevelMeta,
} from "../../src/content/levels";
import {
  containsHan,
  japaneseSpeechText,
} from "../../src/languages/japanese/speech";

describe("built-in content", () => {
  it("loads every manifest collection without failures", async () => {
    const result = await loadBuiltinContent();

    expect(result.failures).toEqual([]);
    expect(result.loadedCollectionIds).toEqual(
      builtinContentManifest.collections.map((entry) => entry.id),
    );
    expect(result.registry.list()).toHaveLength(
      builtinContentManifest.collections.length,
    );
    expect(result.registry.itemCount()).toBe(12148);
    // Per-language totals stay independent of one another.
    expect(
      result.registry
        .list({ languageId: "ja" })
        .flatMap((collection) => collection.items),
    ).toHaveLength(6009);
    expect(
      result.registry
        .list({ languageId: "ru" })
        .flatMap((collection) => collection.items),
    ).toHaveLength(6139);
    expect(result.registry.get("jlpt-n5")?.items).toHaveLength(218);
  });

  it("exposes stable item IDs and category data", async () => {
    const result = await loadBuiltinContent();
    const item = result.registry.getItem("ja:kana:hiragana:vowel:0001");

    expect(item?.collectionId).toBe("ja-kana-hiragana-vowels");
    expect(item?.data).toMatchObject({
      character: "あ",
      romaji: ["a"],
      script: "hiragana",
    });
  });

  it("loads the full kana charts with stable groups", async () => {
    const result = await loadBuiltinContent();
    const hiragana = result.registry.get("ja-kana-hiragana");
    const katakana = result.registry.get("ja-kana-katakana");

    expect(hiragana?.items).toHaveLength(104);
    expect(katakana?.items).toHaveLength(104);
    const groups = new Set(
      (hiragana?.items ?? []).flatMap((item) =>
        item.type === "kana" && item.data.group !== undefined
          ? [item.data.group]
          : [],
      ),
    );
    expect(groups).toEqual(
      new Set(["basic", "dakuten", "handakuten", "combination"]),
    );
    const hiraganaWo = (hiragana?.items ?? []).find(
      (item) => item.type === "kana" && item.data.character === "を",
    );
    expect(hiraganaWo?.type).toBe("kana");
    if (hiraganaWo?.type !== "kana") {
      throw new Error("Expected the hiragana を item.");
    }
    expect(hiraganaWo.data.romaji).toEqual(["wo", "o"]);
    const katakanaKya = (katakana?.items ?? []).find(
      (item) => item.type === "kana" && item.data.character === "キャ",
    );
    expect(katakanaKya?.type).toBe("kana");
    if (katakanaKya?.type !== "kana") {
      throw new Error("Expected the katakana キャ item.");
    }
    expect(katakanaKya.data.romaji).toEqual(["kya"]);
  });

  it("loads conjugation, counter, sentence, and reading collections", async () => {
    const result = await loadBuiltinContent();

    expect(result.registry.get("ja-conjugation-core")?.category).toBe(
      "conjugation",
    );
    expect(result.registry.get("ja-numbers-counters")?.category).toBe(
      "counter",
    );
    expect(result.registry.get("ja-sentences-foundation")?.category).toBe(
      "sentence",
    );
    expect(result.registry.get("ja-reading-foundation")?.category).toBe(
      "reading",
    );
    const teForm = result.registry.getItem("ja:conjugation:kaku:te");
    expect(teForm?.type).toBe("conjugation");
    if (teForm?.type !== "conjugation") {
      throw new Error("Expected the 書く te-form item.");
    }
    expect(teForm.data).toMatchObject({
      value: "書いて",
      valueReading: "かいて",
    });

    const threeBooks = result.registry.getItem("ja:counter:hon:00003");
    expect(threeBooks?.type).toBe("counter");
    if (threeBooks?.type !== "counter") {
      throw new Error("Expected the 3本 counter item.");
    }
    expect(threeBooks.data).toMatchObject({
      value: 3,
      counter: "本",
      reading: "さんぼん",
    });
  });

  it("loads calendar vocabulary with related-item references", async () => {
    const result = await loadBuiltinContent();
    const monday = result.registry.getItem("ja:vocabulary:calendar:0001");

    expect(monday?.type).toBe("vocabulary");
    if (monday?.type !== "vocabulary") {
      throw new Error("Expected the Monday vocabulary item.");
    }
    expect(monday.data).toMatchObject({
      word: "月曜日",
      reading: "げつようび",
      meanings: ["Monday"],
    });
    expect(monday.relatedItemIds).toEqual(["ja:vocabulary:gemination:0002"]);
  });

  it("loads the foundation kanji collection with stroke-order media", async () => {
    const result = await loadBuiltinContent();
    const collection = result.registry.get("ja-kanji-foundation");

    expect(collection?.category).toBe("kanji");
    expect(collection?.items).toHaveLength(20);
    expect(collection?.license).toContain("CC BY-SA");
    const station = result.registry.getItem("ja:kanji:foundation:0001");
    expect(station?.type).toBe("kanji");
    if (station?.type !== "kanji") {
      throw new Error("Expected the 駅 kanji item.");
    }
    expect(station.data).toMatchObject({
      character: "駅",
      strokeCount: 14,
      meanings: ["station"],
    });
    expect(station.media?.[0]?.path).toBe("media/kanjivg/099c5.svg");
    expect(station.relatedItemIds).toEqual(["n5_0001"]);
  });

  it("ships a stroke-order SVG for every foundation kanji", async () => {
    const result = await loadBuiltinContent();
    const collection = result.registry.get("ja-kanji-foundation");

    expect(collection?.items).toHaveLength(20);
    for (const item of collection?.items ?? []) {
      if (item.type !== "kanji") {
        throw new Error(`Unexpected foundation kanji item ${item.id}.`);
      }
      for (const relatedId of item.relatedItemIds ?? []) {
        expect(result.registry.getItem(relatedId)).toBeDefined();
      }
      const codepoint = item.data.character
        .codePointAt(0)
        ?.toString(16)
        .padStart(5, "0");
      expect(codepoint).toBeDefined();
      const media = item.media?.[0];
      expect(media?.kind).toBe("image");
      expect(media?.path).toBe(`media/kanjivg/${codepoint}.svg`);
      expect(
        existsSync(resolve(process.cwd(), "public", media?.path ?? "")),
      ).toBe(true);
    }
  });

  it("exposes JLPT levels for level-aware navigation", async () => {
    const result = await loadBuiltinContent();

    for (const level of JLPT_LEVELS) {
      const collection = result.registry.get(`jlpt-${level.toLowerCase()}`);
      expect(collection).toBeDefined();
      if (collection === undefined) {
        throw new Error(`Expected the ${level} collection.`);
      }
      expect(collectionLevel(collection)).toBe(level);
      expect(jlptLevelMeta(level)?.level).toBe(level);
    }
  });

  it("speaks a kana reading instead of an unreadable kanji", async () => {
    const result = await loadBuiltinContent();
    const kanji = result.registry.getItem("ja:kanji:foundation:0001");

    expect(kanji?.type).toBe("kanji");
    if (kanji?.type !== "kanji") {
      throw new Error("Expected the first Foundation Kanji item.");
    }
    expect(kanji.data.character).toBe("駅");
    expect(japaneseSpeechText(kanji)).toBe("えき");
  });

  it("picks a kana reading for every speech source", async () => {
    const result = await loadBuiltinContent();
    const speech = (id: string): string | undefined => {
      const item = result.registry.getItem(id);
      if (item === undefined) {
        throw new Error(`Expected item ${id}.`);
      }
      return japaneseSpeechText(item);
    };

    // Kanji prefer a standalone example, then a plain kun'yomi, then on'yomi.
    expect(speech("ja:kanji:foundation:0006")).toBe("ひ");
    expect(speech("ja:kanji:foundation:0012")).toBe("ダイ");
    // Vocabulary, sentences, and conjugation use their supplied readings.
    expect(speech("n5_0001")).toBe("えき");
    expect(speech("ja:sentence:foundation:0001")).toBe(
      "わたしはがくせいです。",
    );
    expect(speech("ja:conjugation:taberu:te")).toBe("たべて");
    expect(speech("ja:counter:tsu:00001")).toBe("ひとつ");
  });

  it("never hands kanji to the speech engine", async () => {
    const result = await loadBuiltinContent();
    const offenders = result.registry
      .list()
      .flatMap((collection) => collection.items)
      .flatMap((item) => {
        const text = japaneseSpeechText(item);
        return text !== undefined && containsHan(text)
          ? [`${item.id}: ${text}`]
          : [];
      });

    expect(offenders).toEqual([]);
  });

  it("keeps manifest metadata in sync with the collection", async () => {
    const result = await loadBuiltinContent();
    const entry = builtinContentManifest.collections[0];
    const collection = result.registry.get("ja-kana-hiragana-vowels");

    expect(entry).toBeDefined();
    expect(collection?.name).toBe(entry?.name);
    expect(collection?.description).toBe(entry?.description);
    expect(collection?.items.length).toBe(entry?.itemCount);
  });
});
