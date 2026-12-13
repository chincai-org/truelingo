import { createLazyContentStore, type LazyContentStore } from "../lazy";
import {
  type ContentLoadOptions,
  type ContentLoadResult,
  loadContent,
} from "../loader";
import type { ContentManifestEntry } from "../types";
import { builtinContentManifest } from "./manifest";

/**
 * Web builds load collections lazily as separate chunks. The standalone build
 * inlines these dynamic imports so file:// still works without module loading.
 */
const collectionLoaders: Readonly<Record<string, () => Promise<unknown>>> = {
  "builtin/hiragana-vowels": async () =>
    (await import("./hiragana-vowels")).hiraganaVowelsCollection,
  "builtin/hiragana": async () =>
    (await import("./hiragana")).hiraganaChartCollection,
  "builtin/katakana": async () =>
    (await import("./katakana")).katakanaChartCollection,
  "builtin/katakana-loanwords": async () =>
    (await import("./katakana-loanwords")).katakanaLoanwordsCollection,
  "builtin/gemination-vocabulary": async () =>
    (await import("./gemination-vocabulary")).geminationVocabularyCollection,
  "builtin/calendar-vocabulary": async () =>
    (await import("./calendar-vocabulary")).calendarVocabularyCollection,
  "builtin/numbers-counters": async () =>
    (await import("./numbers-counters")).numbersCountersCollection,
  "builtin/grammar-particles": async () =>
    (await import("./grammar-particles")).grammarParticlesCollection,
  "builtin/conjugation-core": async () =>
    (await import("./conjugation-core")).conjugationCoreCollection,
  "builtin/sentences-foundation": async () =>
    (await import("./sentences-foundation")).foundationSentencesCollection,
  "builtin/reading-foundation": async () =>
    (await import("./reading-foundation")).foundationReadingCollection,
  "builtin/kanji-foundation": async () =>
    (await import("./kanji-foundation")).foundationKanjiCollection,
  "builtin/jlpt/n5": async () => (await import("./jlpt/n5")).n5Collection,
  "builtin/jlpt/n4": async () => (await import("./jlpt/n4")).n4Collection,
  "builtin/jlpt/n3": async () => (await import("./jlpt/n3")).n3Collection,
  "builtin/jlpt/n2": async () => (await import("./jlpt/n2")).n2Collection,
  "builtin/jlpt/n1": async () => (await import("./jlpt/n1")).n1Collection,
  "builtin/russian-alphabet": async () =>
    (await import("./russian/alphabet")).russianAlphabetCollection,
  "builtin/russian-numbers": async () =>
    (await import("./russian/numbers")).russianNumbersCollection,
  "builtin/russian-vocabulary": async () =>
    (await import("./russian/vocabulary")).russianVocabularyCollection,
  "builtin/russian-grammar": async () =>
    (await import("./russian/grammar")).russianGrammarCollection,
  "builtin/russian-sentences": async () =>
    (await import("./russian/sentences")).russianSentencesCollection,
  "builtin/russian-reading": async () =>
    (await import("./russian/reading")).russianReadingCollection,
  "builtin/russian-cefr-a1": async () =>
    (await import("./russian/cefr/a1")).russianA1Collection,
  "builtin/russian-cefr-a2": async () =>
    (await import("./russian/cefr/a2")).russianA2Collection,
  "builtin/russian-cefr-b1": async () =>
    (await import("./russian/cefr/b1")).russianB1Collection,
  "builtin/russian-cefr-b2": async () =>
    (await import("./russian/cefr/b2")).russianB2Collection,
  "builtin/russian-cefr-c1": async () =>
    (await import("./russian/cefr/c1")).russianC1Collection,
  "builtin/russian-cefr-c2": async () =>
    (await import("./russian/cefr/c2")).russianC2Collection,
};

async function loadCollection(entry: ContentManifestEntry): Promise<unknown> {
  const loader = collectionLoaders[entry.contentPath];
  if (loader === undefined) {
    throw new Error(`No bundled loader for "${entry.contentPath}".`);
  }
  return loader();
}

export async function loadBuiltinContent(
  options: ContentLoadOptions = {},
): Promise<ContentLoadResult> {
  return loadContent(
    {
      manifest: builtinContentManifest,
      load: loadCollection,
    },
    options,
  );
}

/**
 * Web entry point: the manifest is available immediately, but collection
 * modules are imported only when a route asks for them.
 */
export function createBuiltinContentStore(
  options: ContentLoadOptions = {},
): LazyContentStore {
  return createLazyContentStore(
    {
      manifest: builtinContentManifest,
      load: loadCollection,
    },
    options,
  );
}
