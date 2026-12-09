import {
  CONTENT_CATEGORY_LABELS,
  type ContentCategory,
  type ContentCollection,
} from "../../content/types";
import { EXERCISE_TYPES } from "../../study/exercises/types";
import { MAX_DELAY_MINUTES, MAX_RETRY_MINUTES } from "../../study/settings";
import type { StudySettings } from "../../study/types";
import { el } from "../../ui/dom";

export interface StudySetFormValues {
  readonly name: string;
  readonly collectionIds: readonly string[];
  readonly settings: StudySettings;
}

export interface StudySetFormOptions {
  readonly collections: readonly ContentCollection[];
  readonly initialName?: string;
  readonly initialCollectionIds?: readonly string[];
  readonly initialSettings: StudySettings;
  readonly submitLabel: string;
  readonly onSubmit: (values: StudySetFormValues) => Promise<void>;
}

const BEHAVIOR_LABELS = {
  never: "Don't appear again",
  next_session: "Appear in next session",
  next_day: "Appear next day",
  constant: "Appear after a set time",
} as const;

const EXERCISE_LABELS: Readonly<Record<StudySettings["exerciseType"], string>> =
  {
    flashcard: "Flashcard",
    typed: "Typed answer",
    "multiple-choice": "Multiple choice",
    matching: "Matching",
    "fill-blank": "Fill in the blank",
    cloze: "Cloze",
    translation: "Translation",
    "sentence-ordering": "Sentence ordering",
    listening: "Listening",
    dictation: "Dictation",
    "audio-comprehension": "Audio comprehension",
    comprehension: "Reading comprehension",
    writing: "Writing",
    recognition: "Recognition",
  };

function field(options: {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
}): {
  readonly wrapper: HTMLElement;
  readonly control: HTMLElement;
} {
  const control = el("div", { className: "form-field__control" });
  const label = el("label", {
    className: "form-field__label",
    text: options.label,
    attributes: { for: options.id },
  });
  const wrapper = el("div", { className: "form-field" }, [label, control]);

  if (options.hint !== undefined) {
    wrapper.append(
      el("p", {
        className: "form-field__hint",
        text: options.hint,
        attributes: { id: `${options.id}-hint` },
      }),
    );
  }
  return { wrapper, control };
}

function numberInput(options: {
  readonly id: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
}): HTMLInputElement {
  const input = el("input", {
    className: "form-input",
    attributes: {
      id: options.id,
      name: options.id,
      type: "number",
      min: String(options.min),
      max: String(options.max),
      step: "1",
      inputmode: "numeric",
    },
  });
  input.value = String(options.value);
  return input;
}

function checkbox(options: {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly checked: boolean;
}): { readonly wrapper: HTMLLabelElement; readonly input: HTMLInputElement } {
  const input = el("input", {
    attributes: { id: options.id, name: options.id, type: "checkbox" },
  });
  input.checked = options.checked;

  return {
    wrapper: el("label", { className: "check-field" }, [
      input,
      el("span", { className: "check-field__copy" }, [
        el("strong", { text: options.label }),
        el("small", { text: options.hint }),
      ]),
    ]),
    input,
  };
}

function radio(options: {
  readonly name: string;
  readonly value: string;
  readonly label: string;
  readonly hint: string;
  readonly checked: boolean;
}): HTMLLabelElement {
  const input = el("input", {
    attributes: {
      type: "radio",
      name: options.name,
      value: options.value,
    },
  });
  input.checked = options.checked;
  return el("label", { className: "mode-choice" }, [
    input,
    el("span", { className: "mode-choice__copy" }, [
      el("strong", { text: options.label }),
      el("small", { text: options.hint }),
    ]),
  ]);
}

function behaviorSelect(options: {
  readonly id: string;
  readonly value: StudySettings["correctBehavior"];
}): HTMLSelectElement {
  const control = el("select", {
    className: "form-input",
    attributes: { id: options.id, name: options.id },
  });
  for (const [value, label] of Object.entries(BEHAVIOR_LABELS)) {
    control.append(el("option", { text: label, attributes: { value } }));
  }
  control.value = options.value;
  return control;
}

/**
 * Framework-free study-set form. It keeps its own state and reports only
 * validated values to the caller.
 */
export function createStudySetForm(
  options: StudySetFormOptions,
): HTMLFormElement {
  const selected = new Set(options.initialCollectionIds ?? []);
  const settings: StudySettings = { ...options.initialSettings };
  const form = el("form", { className: "study-form" });
  const error = el("p", {
    className: "form-error",
    attributes: { role: "alert" },
  });
  error.hidden = true;

  const nameField = field({
    id: "study-set-name",
    label: "Study set name",
  });
  const nameInput = el("input", {
    className: "form-input",
    attributes: {
      id: "study-set-name",
      name: "study-set-name",
      type: "text",
      maxlength: "100",
      autocomplete: "off",
    },
  });
  nameInput.value = options.initialName ?? "";
  nameField.control.append(nameInput);

  const collectionCount = el("span", { className: "count-pill" });
  const collectionsSection = el("fieldset", { className: "form-fieldset" }, [
    el("legend", { text: "Content collections" }),
    el("div", { className: "form-legend-row" }, [
      el("p", {
        className: "muted",
        text: "Choose the decks that belong to this study set.",
      }),
      collectionCount,
    ]),
  ]);

  const groups = new Map<ContentCategory, ContentCollection[]>();
  for (const collection of options.collections) {
    const group = groups.get(collection.category);
    if (group === undefined) {
      groups.set(collection.category, [collection]);
    } else {
      group.push(collection);
    }
  }

  const groupState: {
    readonly group: readonly ContentCollection[];
    readonly button: HTMLButtonElement;
    readonly inputs: readonly HTMLInputElement[];
  }[] = [];

  for (const [category, group] of groups) {
    const selectAll = el("button", {
      className: "button button--small button--secondary",
      text: "Select all",
      attributes: { type: "button" },
    });

    const inputs: HTMLInputElement[] = [];
    const list = el("div", { className: "collection-options" });
    for (const collection of group) {
      const input = el("input", {
        attributes: { type: "checkbox" },
      });
      input.checked = selected.has(collection.id);
      input.dataset.collectionId = collection.id;
      input.addEventListener("change", () => {
        if (input.checked) {
          selected.add(collection.id);
        } else {
          selected.delete(collection.id);
        }
        syncSelection();
      });
      inputs.push(input);

      list.append(
        el("label", { className: "collection-option" }, [
          input,
          el("span", { className: "collection-option__copy" }, [
            el("strong", { text: collection.name }),
            el("small", {
              text: `${collection.items.length} learning item${
                collection.items.length === 1 ? "" : "s"
              }`,
            }),
          ]),
        ]),
      );
    }

    selectAll.addEventListener("click", () => {
      const allSelected = group.every((collection) =>
        selected.has(collection.id),
      );
      for (const collection of group) {
        if (allSelected) {
          selected.delete(collection.id);
        } else {
          selected.add(collection.id);
        }
      }
      syncSelection();
    });

    groupState.push({ group, button: selectAll, inputs });
    collectionsSection.append(
      el("section", { className: "collection-group" }, [
        el("div", { className: "collection-group__heading" }, [
          el("h3", { text: CONTENT_CATEGORY_LABELS[category] }),
          selectAll,
        ]),
        list,
      ]),
    );
  }

  const syncSelection = (): void => {
    collectionCount.textContent = `${selected.size} selected`;
    for (const state of groupState) {
      const allSelected = state.group.every((collection) =>
        selected.has(collection.id),
      );
      state.button.textContent = allSelected ? "Clear all" : "Select all";
      for (const input of state.inputs) {
        input.checked = selected.has(input.dataset.collectionId ?? "");
      }
    }
  };
  syncSelection();

  const exerciseField = field({
    id: "exercise-type",
    label: "Exercise type",
    hint: "Types the content cannot support fall back to a typed answer.",
  });
  const exerciseSelect = el("select", {
    className: "form-input",
    attributes: { id: "exercise-type", name: "exercise-type" },
  });
  for (const type of EXERCISE_TYPES) {
    exerciseSelect.append(
      el("option", {
        text: EXERCISE_LABELS[type],
        attributes: { value: type },
      }),
    );
  }
  exerciseSelect.value = settings.exerciseType;
  exerciseField.control.append(exerciseSelect);

  const correctBehavior = behaviorSelect({
    id: "correct-behavior",
    value: settings.correctBehavior,
  });
  const wrongBehavior = behaviorSelect({
    id: "wrong-behavior",
    value: settings.wrongBehavior,
  });
  const correctDelay = numberInput({
    id: "correct-delay",
    value: settings.correctDelayMinutes,
    min: 1,
    max: MAX_DELAY_MINUTES,
  });
  const wrongDelay = numberInput({
    id: "wrong-delay",
    value: settings.wrongDelayMinutes,
    min: 1,
    max: MAX_DELAY_MINUTES,
  });

  const behaviorGrid = el("div", { className: "behavior-grid" });
  const delayFields: {
    readonly select: HTMLSelectElement;
    readonly field: HTMLElement;
  }[] = [];

  for (const result of ["correct", "wrong"] as const) {
    const select = result === "correct" ? correctBehavior : wrongBehavior;
    const delay = result === "correct" ? correctDelay : wrongDelay;
    const delayField = field({
      id: `${result}-delay`,
      label: "Minutes",
    });
    delayField.control.append(delay);
    delayFields.push({ select, field: delayField.wrapper });
    behaviorGrid.append(
      el("div", { className: "behavior-panel" }, [
        el("h3", { text: `After a ${result} answer` }),
        select,
        delayField.wrapper,
      ]),
    );
  }

  const retryField = field({
    id: "wrong-retry",
    label: "Wrong answer retry (minutes)",
  });
  const retryInput = numberInput({
    id: "wrong-retry",
    value: settings.wrongRetryMinutes,
    min: 1,
    max: MAX_RETRY_MINUTES,
  });
  retryField.control.append(retryInput);

  const reviewMode = el("fieldset", { className: "form-fieldset" }, [
    el("legend", { text: "Study behavior" }),
    el("div", { className: "mode-choices" }, [
      radio({
        name: "review-mode",
        value: "srs",
        label: "Spaced repetition",
        hint: "Intervals grow automatically as you answer correctly.",
        checked: settings.reviewMode === "srs",
      }),
      radio({
        name: "review-mode",
        value: "once",
        label: "Answer once",
        hint: "A card retires after its first answer, right or wrong.",
        checked: settings.reviewMode === "once",
      }),
      radio({
        name: "review-mode",
        value: "wrong_only",
        label: "Wrong answers only",
        hint: "Correct cards retire; missed cards return after the retry delay.",
        checked: settings.reviewMode === "wrong_only",
      }),
      radio({
        name: "review-mode",
        value: "simple",
        label: "Fixed behavior",
        hint: "Choose exactly when correct and wrong cards return.",
        checked: settings.reviewMode === "simple",
      }),
    ]),
    behaviorGrid,
    retryField.wrapper,
  ]);

  const modeInputs = [
    ...reviewMode.querySelectorAll<HTMLInputElement>(
      'input[name="review-mode"]',
    ),
  ];

  const selectedMode = (): StudySettings["reviewMode"] => {
    const value = modeInputs.find((input) => input.checked)?.value;
    return value === "once" || value === "wrong_only" || value === "simple"
      ? value
      : "srs";
  };

  const syncMode = (): void => {
    const current = selectedMode();
    behaviorGrid.hidden = current !== "simple";
    retryField.wrapper.hidden = current === "simple" || current === "once";
  };
  for (const input of modeInputs) {
    input.addEventListener("change", syncMode);
  }
  syncMode();

  const syncDelays = (): void => {
    for (const entry of delayFields) {
      entry.field.hidden = entry.select.value !== "constant";
    }
  };
  for (const entry of delayFields) {
    entry.select.addEventListener("change", syncDelays);
  }
  syncDelays();

  const collectRandomly = checkbox({
    id: "collect-randomly",
    label: "Collect cards randomly",
    hint: "Choose new cards randomly from all selected collections.",
    checked: settings.collectRandomly,
  });
  const autoSubmission = checkbox({
    id: "auto-submission",
    label: "Auto-submit correct answers",
    hint: "Move on as soon as a matching reading is typed.",
    checked: settings.autoSubmission,
  });
  const showDefinition = checkbox({
    id: "show-definition",
    label: "Show definition after a correct answer",
    hint: "Keep the answer visible before moving to the next card.",
    checked: settings.showDefinitionAfterCorrect,
  });

  const submit = el("button", {
    className: "button",
    text: options.submitLabel,
    attributes: { type: "submit" },
  });

  form.append(
    nameField.wrapper,
    collectionsSection,
    exerciseField.wrapper,
    reviewMode,
    collectRandomly.wrapper,
    autoSubmission.wrapper,
    showDefinition.wrapper,
    error,
    el("div", { className: "form-actions" }, [submit]),
  );

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    error.hidden = true;

    const name = nameInput.value.trim();
    if (name.length === 0) {
      error.textContent = "Enter a study set name.";
      error.hidden = false;
      nameInput.setAttribute("aria-invalid", "true");
      nameInput.focus();
      return;
    }
    nameInput.removeAttribute("aria-invalid");

    if (selected.size === 0) {
      error.textContent = "Choose at least one content collection.";
      error.hidden = false;
      collectionsSection.setAttribute("aria-invalid", "true");
      collectionsSection
        .querySelector<HTMLInputElement>('input[type="checkbox"]')
        ?.focus();
      return;
    }
    collectionsSection.removeAttribute("aria-invalid");

    submit.disabled = true;
    submit.textContent = "Saving…";
    void options
      .onSubmit({
        name,
        collectionIds: [...selected],
        settings: {
          ...settings,
          exerciseType: exerciseSelect.value as StudySettings["exerciseType"],
          reviewMode: selectedMode(),
          collectRandomly: collectRandomly.input.checked,
          autoSubmission: autoSubmission.input.checked,
          showDefinitionAfterCorrect: showDefinition.input.checked,
          correctBehavior:
            correctBehavior.value as StudySettings["correctBehavior"],
          wrongBehavior: wrongBehavior.value as StudySettings["wrongBehavior"],
          correctDelayMinutes: Number(correctDelay.value),
          wrongDelayMinutes: Number(wrongDelay.value),
          wrongRetryMinutes: Number(retryInput.value),
        },
      })
      .catch((submitError: unknown) => {
        error.textContent =
          submitError instanceof Error
            ? submitError.message
            : "Could not save this study set.";
        error.hidden = false;
        submit.disabled = false;
        submit.textContent = options.submitLabel;
      });
  });

  return form;
}
