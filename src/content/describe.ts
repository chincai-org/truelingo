import type { LanguageModule } from "../languages/types";
import type { ContentItem } from "./types";
/**
 * Shared display strings for library, dictionary, and item detail views.
 * These helpers never inject markup and never mutate content data.
 */
export function contentPrimaryText(item: ContentItem): string {
  switch (item.type) {
    case "kana":
    case "kanji":
      return item.data.character;
    case "vocabulary":
      return item.data.word;
    case "grammar":
      return item.data.pattern;
    case "conjugation":
      return `${item.data.dictionaryForm} → ${item.data.value}`;
    case "counter":
      return `${item.data.value}${item.data.counter ?? ""}`;
    case "sentence":
      return item.data.text;
    case "reading":
      return item.data.title;
    case "custom":
      return item.id;
  }
}

export function contentSecondaryText(
  item: ContentItem,
  language?: Pick<LanguageModule, "displayReading">,
): string {
  const show = (reading: string): string =>
    language?.displayReading?.(reading) ?? reading;
  switch (item.type) {
    case "kana":
      return item.data.romaji.join(", ");
    case "kanji":
      return item.data.meanings.join(", ");
    case "vocabulary": {
      const readings =
        item.data.readings ??
        (item.data.reading === undefined ? [] : [item.data.reading]);
      return [...readings.map(show), ...item.data.meanings].join(" · ");
    }
    case "grammar":
      return item.data.meaning;
    case "conjugation":
      return `${item.data.formLabel} · ${item.data.meanings.join(", ")}`;
    case "counter":
      return `${show(item.data.reading)} · ${item.data.meanings.join(", ")}`;
    case "sentence":
      return item.data.translation;
    case "reading":
      return item.data.translation;
    case "custom":
      return "";
  }
}

function exampleText(
  examples:
    | readonly {
        readonly japanese?: string;
        readonly word?: string;
        readonly text?: string;
        readonly translation?: string;
        readonly meaning?: string;
      }[]
    | undefined,
): string[] {
  if (examples === undefined) {
    return [];
  }
  return examples.flatMap((example) => [
    example.text ?? example.japanese ?? example.word ?? "",
    example.translation ?? example.meaning ?? "",
  ]);
}

/** Text fields used by local reference search, including readings and examples. */
export function contentSearchText(item: ContentItem): string {
  const shared = [
    item.id,
    item.level ?? "",
    ...item.tags,
    ...(item.relatedItemIds ?? []),
  ];
  switch (item.type) {
    case "kana":
      return [
        ...shared,
        item.data.character,
        item.data.script,
        ...item.data.romaji,
      ].join(" ");
    case "kanji":
      return [
        ...shared,
        item.data.character,
        ...item.data.onyomi,
        ...item.data.kunyomi,
        ...item.data.meanings,
        ...(item.data.radicals ?? []),
        ...(item.data.components ?? []),
        ...exampleText(item.data.examples),
      ].join(" ");
    case "vocabulary":
      return [
        ...shared,
        item.data.word,
        item.data.reading ?? "",
        ...(item.data.readings ?? []),
        ...item.data.meanings,
        item.data.pitchAccent ?? "",
        ...exampleText(item.data.examples),
      ].join(" ");
    case "grammar":
      return [
        ...shared,
        item.data.pattern,
        item.data.meaning,
        item.data.explanation ?? "",
        item.data.comparison ?? "",
        ...exampleText(item.data.examples),
      ].join(" ");
    case "conjugation":
      return [
        ...shared,
        item.data.dictionaryForm,
        item.data.reading,
        ...item.data.meanings,
        item.data.formLabel,
        item.data.value,
        item.data.valueReading ?? "",
        ...exampleText(item.data.examples),
      ].join(" ");
    case "counter":
      return [
        ...shared,
        String(item.data.value),
        item.data.counter ?? "",
        item.data.reading,
        item.data.numberReading ?? "",
        ...item.data.meanings,
        item.data.usage ?? "",
      ].join(" ");
    case "sentence":
      return [
        ...shared,
        item.data.text,
        item.data.reading ?? "",
        item.data.translation,
        item.data.notes ?? "",
        ...(item.data.tokens ?? []),
      ].join(" ");
    case "reading":
      return [
        ...shared,
        item.data.title,
        item.data.text,
        item.data.reading ?? "",
        item.data.translation,
        item.data.question.prompt,
        ...item.data.question.choices,
      ].join(" ");
    case "custom":
      return [...shared, JSON.stringify(item.data)].join(" ");
  }
}
