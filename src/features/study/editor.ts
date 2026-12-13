import type { AppContext } from "../../app-context";
import type { ContentRegistry } from "../../content/registry";
import type { ContentCollection } from "../../content/types";
import { DEFAULT_STUDY_SETTINGS } from "../../study/types";
import { loadSection } from "../../ui/async-section";
import { el, link } from "../../ui/dom";
import { createPage } from "../../ui/page";
import { createStudySetForm, type StudySetFormValues } from "./form";

/**
 * The picker shows the active language plus every collection already used by
 * this set. A set can keep a collection from another language after a language
 * switch, and hiding it would make the selection count impossible to
 * understand or change.
 */
export function studySetCollections(
  content: ContentRegistry,
  languageId: string,
  collectionIds: readonly string[] = [],
): readonly ContentCollection[] {
  const active = content.list({ languageId });
  const selected = new Set(active.map((collection) => collection.id));
  const extra: ContentCollection[] = [];
  for (const collectionId of collectionIds) {
    if (selected.has(collectionId)) {
      continue;
    }
    const collection = content.get(collectionId);
    if (collection !== undefined) {
      selected.add(collection.id);
      extra.push(collection);
    }
  }
  return [...active, ...extra];
}

export function createStudySetEditorView(
  context: AppContext,
  studySetId: string | undefined,
): HTMLElement {
  const content = el("div");

  const save = async (values: StudySetFormValues): Promise<void> => {
    const saved =
      studySetId === undefined
        ? await context.study.create(values)
        : await context.study.update(studySetId, values);
    window.location.hash = `#/study/${encodeURIComponent(saved.id)}`;
  };

  if (studySetId === undefined) {
    content.append(
      createStudySetForm({
        collections: studySetCollections(context.content, context.language.id),
        initialSettings: DEFAULT_STUDY_SETTINGS,
        submitLabel: "Create study set",
        onSubmit: save,
      }),
    );
  } else {
    const id = studySetId;
    loadSection({
      container: content,
      loadingText: "Loading study set settings…",
      load: () => context.study.get(id),
      render: (studySet) => {
        if (studySet === undefined) {
          return el("section", { className: "panel" }, [
            el("h2", {
              className: "panel__title",
              text: "Study set not found",
            }),
            link("#/study", "Back to study sets", "button"),
          ]);
        }
        return createStudySetForm({
          collections: studySetCollections(
            context.content,
            context.language.id,
            studySet.collectionIds,
          ),
          initialName: studySet.name,
          initialCollectionIds: studySet.collectionIds,
          initialSettings: studySet.settings,
          submitLabel: "Save settings",
          onSubmit: save,
        });
      },
    });
  }

  return createPage({
    eyebrow: studySetId === undefined ? "New study set" : "Edit study set",
    title:
      studySetId === undefined ? "Build your practice" : "Tune your practice",
    intro: "Choose the cards and behavior that belong to this study set.",
    children: [
      el("div", { className: "button-row" }, [
        link(
          studySetId === undefined
            ? "#/study"
            : `#/study/${encodeURIComponent(studySetId)}`,
          studySetId === undefined
            ? "← Back to study sets"
            : "← Back to study set",
          "text-link",
        ),
      ]),
      content,
    ],
  });
}
