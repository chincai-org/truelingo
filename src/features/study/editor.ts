import type { AppContext } from "../../app-context";
import type { ContentCollection } from "../../content/types";
import { DEFAULT_STUDY_SETTINGS } from "../../study/types";
import { loadSection } from "../../ui/async-section";
import { el, link } from "../../ui/dom";
import { createPage } from "../../ui/page";
import { createStudySetForm, type StudySetFormValues } from "./form";

export function createStudySetEditorView(
  context: AppContext,
  studySetId: string | undefined,
): HTMLElement {
  const content = el("div");
  const activeCollections = (): readonly ContentCollection[] =>
    context.content.list({ languageId: context.language.id });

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
        collections: activeCollections(),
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
          collections: activeCollections(),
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
