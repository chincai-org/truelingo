import type { AppContext } from "../../app-context";
import {
  contentPrimaryText,
  contentSecondaryText,
} from "../../content/describe";
import type { ContentCollection, ContentItem } from "../../content/types";
import { findLanguage } from "../../languages";
import { createAudioPlayer } from "../../ui/audio-player";
import { el, link } from "../../ui/dom";
import { furiganaFragment } from "../../ui/furigana";
import { createPage } from "../../ui/page";
import { createShadowingPanel } from "../../ui/shadowing";
import { createWritingPractice } from "../../ui/writing-practice";

function itemHref(collectionId: string, itemId: string): string {
  return `#/library/${encodeURIComponent(collectionId)}/item/${encodeURIComponent(itemId)}`;
}

function section(
  title: string,
  children: readonly (Node | string)[],
): HTMLElement {
  return el("section", { className: "detail-section" }, [
    el("h3", { className: "detail-section__title", text: title }),
    ...children,
  ]);
}

function definitionRows(
  rows: readonly { readonly label: string; readonly value: Node | string }[],
): HTMLElement | undefined {
  const visible = rows.filter(
    (row) =>
      (typeof row.value === "string" && row.value.trim().length > 0) ||
      typeof row.value !== "string",
  );
  if (visible.length === 0) {
    return undefined;
  }
  const list = el("dl", { className: "detail-list" });
  for (const row of visible) {
    list.append(el("dt", { text: row.label }), el("dd", {}, [row.value]));
  }
  return list;
}

function commaList(values: readonly string[] | undefined): string {
  return values === undefined || values.length === 0 ? "" : values.join(" · ");
}

function readingList(
  values: readonly string[] | undefined,
  language: AppContext["language"],
): string {
  return commaList(
    values?.map((reading) => language.displayReading?.(reading) ?? reading),
  );
}

function exampleList(
  examples:
    | readonly {
        readonly text?: string;
        readonly word?: string;
        readonly reading?: string;
        readonly translation?: string;
        readonly meaning?: string;
      }[]
    | undefined,
  lang: string,
): HTMLElement | undefined {
  if (examples === undefined || examples.length === 0) {
    return undefined;
  }
  const list = el("ul", { className: "detail-examples" });
  for (const example of examples) {
    const text = example.text ?? example.word ?? "";
    list.append(
      el("li", {}, [
        el("strong", { text, attributes: { lang } }),
        example.reading === undefined
          ? ""
          : el("span", { className: "muted", text: ` (${example.reading})` }),
        el("span", {
          text: ` — ${example.translation ?? example.meaning ?? ""}`,
        }),
      ]),
    );
  }
  return list;
}

function pitchAccentValue(
  value: string | undefined,
  language: AppContext["language"],
): Node | string {
  if (value === undefined || value.trim().length === 0) {
    return "";
  }
  const format = language.formatPitchAccent?.(value);
  if (format === undefined) {
    return value;
  }
  return el(
    "span",
    {
      className: "pitch-accent",
      attributes: { "aria-label": `Pitch contour: ${format.description}` },
    },
    [
      el("span", { className: "pitch-accent__value", text: value }),
      el(
        "span",
        {
          className: "pitch-accent__contour",
          attributes: { "aria-hidden": "true" },
        },
        format.morae.map((mora) =>
          el("span", {
            className: `pitch-accent__mora pitch-accent__mora--${mora.toLowerCase()}`,
            text: mora,
          }),
        ),
      ),
    ],
  );
}

function dataSection(item: ContentItem): HTMLElement | undefined {
  // Readings, pitch accent, and furigana belong to the item's language, not
  // the language currently selected in the UI. Otherwise an item opened from
  // a mixed-language study set would lose its annotations.
  const language = findLanguage(item.languageId);
  switch (item.type) {
    case "kana": {
      const rows = definitionRows([
        { label: "Romaji", value: commaList(item.data.romaji) },
        { label: "Script", value: item.data.script },
        { label: "Group", value: item.data.group ?? "" },
      ]);
      return rows === undefined ? undefined : section("Details", [rows]);
    }
    case "kanji": {
      const readings = definitionRows([
        {
          label: "On readings",
          value: readingList(item.data.onyomi, language),
        },
        {
          label: "Kun readings",
          value: readingList(item.data.kunyomi, language),
        },
        { label: "Meanings", value: commaList(item.data.meanings) },
        {
          label: "Stroke count",
          value:
            item.data.strokeCount === undefined
              ? ""
              : String(item.data.strokeCount),
        },
        { label: "Radicals", value: commaList(item.data.radicals) },
        { label: "Components", value: commaList(item.data.components) },
      ]);
      const examples = exampleList(item.data.examples, language.id);
      return section("Kanji details", [
        ...(readings === undefined ? [] : [readings]),
        ...(examples === undefined ? [] : [examples]),
      ]);
    }
    case "vocabulary": {
      const readings = definitionRows([
        { label: "Readings", value: readingList(item.data.readings, language) },
        { label: "Meanings", value: commaList(item.data.meanings) },
        { label: "Part of speech", value: commaList(item.data.partOfSpeech) },
        {
          label: "Pitch accent",
          value: pitchAccentValue(item.data.pitchAccent, language),
        },
      ]);
      const examples = exampleList(item.data.examples, language.id);
      return section("Vocabulary details", [
        ...(readings === undefined ? [] : [readings]),
        ...(examples === undefined ? [] : [examples]),
      ]);
    }
    case "grammar": {
      const rows = definitionRows([
        { label: "Pattern", value: item.data.pattern },
        { label: "Meaning", value: item.data.meaning },
        { label: "Explanation", value: item.data.explanation ?? "" },
        { label: "Comparison", value: item.data.comparison ?? "" },
      ]);
      const examples = exampleList(item.data.examples, language.id);
      const cloze =
        item.data.cloze === undefined
          ? undefined
          : definitionRows([
              { label: "Cloze", value: item.data.cloze.text },
              { label: "Answer", value: item.data.cloze.answer },
            ]);
      return section("Grammar details", [
        ...(rows === undefined ? [] : [rows]),
        ...(examples === undefined ? [] : [examples]),
        ...(cloze === undefined ? [] : [cloze]),
      ]);
    }
    case "conjugation": {
      const rows = definitionRows([
        { label: "Dictionary form", value: item.data.dictionaryForm },
        { label: "Reading", value: item.data.reading },
        { label: "Form", value: item.data.formLabel },
        { label: "Value", value: item.data.value },
        { label: "Value reading", value: item.data.valueReading ?? "" },
        { label: "Meanings", value: commaList(item.data.meanings) },
      ]);
      const examples = exampleList(item.data.examples, language.id);
      return section("Conjugation details", [
        ...(rows === undefined ? [] : [rows]),
        ...(examples === undefined ? [] : [examples]),
      ]);
    }
    case "counter": {
      const rows = definitionRows([
        { label: "Value", value: String(item.data.value) },
        { label: "Counter", value: item.data.counter ?? "" },
        { label: "Reading", value: item.data.reading },
        { label: "Number reading", value: item.data.numberReading ?? "" },
        { label: "Meanings", value: commaList(item.data.meanings) },
        { label: "Usage", value: item.data.usage ?? "" },
      ]);
      return rows === undefined
        ? undefined
        : section("Counter details", [rows]);
    }
    case "sentence": {
      const text = el("p", {
        className: "detail-passage",
        attributes: { lang: language.id },
      });
      text.append(
        furiganaFragment(item.data.furigana ?? item.data.text, language),
      );
      const rows = definitionRows([
        { label: "Reading", value: item.data.reading ?? "" },
        { label: "Translation", value: item.data.translation },
        { label: "Tokens", value: commaList(item.data.tokens) },
        { label: "Notes", value: item.data.notes ?? "" },
      ]);
      return section("Sentence details", [
        text,
        ...(rows === undefined ? [] : [rows]),
      ]);
    }
    case "reading": {
      const text = el("p", {
        className: "detail-passage",
        attributes: { lang: language.id },
      });
      text.append(
        furiganaFragment(item.data.furigana ?? item.data.text, language),
      );
      const rows = definitionRows([
        { label: "Reading", value: item.data.reading ?? "" },
        { label: "Translation", value: item.data.translation },
        { label: "Question", value: item.data.question.prompt },
        { label: "Choices", value: commaList(item.data.question.choices) },
        {
          label: "Answer",
          value:
            item.data.question.choices[item.data.question.answerIndex] ?? "",
        },
        {
          label: "Explanation",
          value: item.data.question.explanation ?? "",
        },
      ]);
      return section("Reading details", [
        text,
        ...(rows === undefined ? [] : [rows]),
      ]);
    }
    case "custom":
      return section("Custom data", [
        el("pre", {
          className: "detail-json",
          text: JSON.stringify(item.data, null, 2),
        }),
      ]);
  }
}

function relatedItems(
  context: AppContext,
  item: ContentItem,
): HTMLElement | undefined {
  const links: HTMLElement[] = [];
  for (const relatedId of item.relatedItemIds ?? []) {
    const related = context.content.getItem(relatedId);
    if (related === undefined) {
      continue;
    }
    links.push(
      link(
        itemHref(related.collectionId, related.id),
        contentPrimaryText(related),
        "text-link",
      ),
    );
  }
  if (links.length === 0) {
    return undefined;
  }
  return section("Related items", [
    el("div", { className: "button-row" }, links),
  ]);
}

function metadataSection(
  collection: ContentCollection,
  item: ContentItem,
): HTMLElement {
  const rows = definitionRows([
    { label: "Collection", value: collection.name },
    { label: "Category", value: item.type },
    { label: "Level", value: item.level ?? "" },
    { label: "Tags", value: commaList(item.tags) },
    { label: "Source", value: item.source ?? "" },
    { label: "Attribution", value: collection.attribution ?? "" },
    { label: "License", value: collection.license ?? "" },
    { label: "Item ID", value: item.id },
  ]);
  return section("Reference", [
    ...(rows === undefined ? [] : [rows]),
    link(
      `#/library/${encodeURIComponent(collection.id)}`,
      "← Back to collection",
      "text-link",
    ),
  ]);
}

export function createItemDetailView(
  context: AppContext,
  collectionId: string,
  itemId: string,
): HTMLElement {
  const collection = context.content.get(collectionId);
  const item = context.content.getItem(itemId);
  if (collection === undefined || item === undefined) {
    return createPage({
      eyebrow: "Library",
      title: "Item not found",
      intro: `No item is registered with the ID "${itemId}" in this collection.`,
      children: [link("#/library", "Back to library", "button")],
    });
  }

  const primary = contentPrimaryText(item);
  const mediaSection = el("section", { className: "detail-section" });
  mediaSection.hidden = true;
  const extras = el("div", { className: "detail-extras" });
  const media = item.media ?? [];
  const speechText = findLanguage(item.languageId).speechText?.(item);
  // Kanji always get the panel so recording practice survives imported items
  // whose reading the speech engine cannot speak.
  const hasShadowing = speechText !== undefined || item.type === "kanji";

  const renderGuidance = (
    images: readonly { readonly url: string; readonly alt: string }[],
    audio: readonly { readonly url: string; readonly label: string }[],
  ): void => {
    if (item.type === "kanji") {
      extras.append(
        createWritingPractice({
          character: item.data.character,
          ...(images[0] === undefined ? {} : { guideUrl: images[0].url }),
        }),
      );
    }
    if (hasShadowing) {
      extras.append(
        createShadowingPanel({
          languageId: item.languageId,
          ...(speechText === undefined ? {} : { speechText }),
          ...(audio[0] === undefined ? {} : { referenceUrl: audio[0].url }),
        }),
      );
    }
  };

  if (media.length > 0) {
    void Promise.all(
      media.map((reference) => context.media.resolve(reference, collection.id)),
    )
      .then((urls) => {
        const nodes: Node[] = [
          el("h3", { className: "detail-section__title", text: "Media" }),
        ];
        const images: { url: string; alt: string }[] = [];
        const audio: { url: string; label: string }[] = [];
        const videos: string[] = [];
        urls.forEach((url, index) => {
          const reference = media[index];
          if (url === undefined || reference === undefined) {
            return;
          }
          if (reference.kind === "image") {
            images.push({ url, alt: reference.alt ?? primary });
          } else if (reference.kind === "audio") {
            audio.push({
              url,
              label: reference.alt ?? "Item audio",
            });
          } else if (reference.kind === "video") {
            videos.push(url);
          } else {
            nodes.push(link(url, reference.alt ?? "Open media", "text-link"));
          }
        });
        for (const image of images) {
          nodes.push(
            el("figure", { className: "detail-figure" }, [
              el("img", {
                attributes: {
                  src: image.url,
                  alt: image.alt,
                  loading: "lazy",
                },
              }),
            ]),
          );
        }
        // When a shadowing panel is rendered, it owns the first audio
        // reference. Avoid showing the same clip twice; any extra clips stay
        // in the generic media list.
        const mediaAudio = hasShadowing ? audio.slice(1) : audio;
        for (const clip of mediaAudio) {
          nodes.push(
            createAudioPlayer({
              sources: [clip.url],
              label: clip.label,
            }),
          );
        }
        for (const video of videos) {
          nodes.push(
            el("video", {
              className: "detail-video",
              attributes: { controls: "", src: video },
            }),
          );
        }
        mediaSection.replaceChildren(...nodes);
        mediaSection.hidden = nodes.length <= 1;
        renderGuidance(images, audio);
      })
      .catch((error: unknown) => {
        mediaSection.replaceChildren(
          el("p", {
            className: "form-error",
            text:
              error instanceof Error
                ? `Media could not be loaded: ${error.message}`
                : "Media could not be loaded.",
            attributes: { role: "alert" },
          }),
        );
        mediaSection.hidden = false;
        renderGuidance([], []);
      });
  } else {
    renderGuidance([], []);
  }

  const data = dataSection(item);
  const related = relatedItems(context, item);
  const children: HTMLElement[] = [
    el("p", {
      className: "detail-summary",
      text: contentSecondaryText(item, findLanguage(item.languageId)),
      attributes: { lang: item.languageId },
    }),
    el(
      "div",
      { className: "detail-character", attributes: { lang: item.languageId } },
      [el("span", { text: primary })],
    ),
    ...(data === undefined ? [] : [data]),
    mediaSection,
    extras,
    ...(related === undefined ? [] : [related]),
    metadataSection(collection, item),
  ];

  return createPage({
    eyebrow: `${collection.name} · ${collection.category}`,
    title: primary,
    children,
  });
}
