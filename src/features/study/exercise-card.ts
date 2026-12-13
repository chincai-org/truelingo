import type { AppContext } from "../../app-context";
import { describeError } from "../../core/errors";
import { findLanguage } from "../../languages";
import type { LanguageModule } from "../../languages/types";
import { evaluateExercise } from "../../study/exercises/evaluate";
import type {
  ExerciseDefinition,
  ExerciseResponse,
} from "../../study/exercises/types";
import type { StudyCard, StudyQueue } from "../../study/types";
import { createAudioPlayer, pauseAllAudio } from "../../ui/audio-player";
import { el } from "../../ui/dom";
import { furiganaFragment } from "../../ui/furigana";
import { createAnswerInputState } from "./input";

/** True when the text uses a non-Latin script, so the answer needs that IME. */
function isNonLatin(value: string): boolean {
  return /\p{Script=Cyrillic}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Han}/u.test(
    value,
  );
}

function usesConvertedInput(exercise: ExerciseDefinition): boolean {
  if (exercise.answer.kind !== "text") {
    return false;
  }
  if (exercise.answer.answerType === "text") {
    return false;
  }
  if (exercise.answer.answerType === "kana") {
    return true;
  }
  return exercise.answer.accepted.some((answer) => isNonLatin(answer));
}

function expectedAnswers(exercise: ExerciseDefinition): readonly string[] {
  const answer = exercise.answer;
  switch (answer.kind) {
    case "text":
      return answer.accepted;
    case "reveal":
      return answer.answers;
    case "order":
      return [answer.tokens.join(" ")];
    case "matching":
      return answer.pairs.map((pair) => `${pair.left} → ${pair.right}`);
    case "choice":
      return (exercise.choices ?? [])
        .filter((choice) => answer.correctChoiceIds.includes(choice.id))
        .map((choice) => choice.label);
  }
}

function answerChips(
  values: readonly string[],
  lang: string | undefined,
): HTMLElement {
  return el(
    "p",
    { className: "reading-chips" },
    values.map((value) =>
      el("strong", {
        text: value,
        ...(lang !== undefined && isNonLatin(value)
          ? { attributes: { lang } }
          : {}),
      }),
    ),
  );
}

function meaningItems(card: StudyCard): HTMLElement {
  const list = el("ul", { className: "meaning-list" });
  for (const meaning of card.meaning.split(";")) {
    const trimmed = meaning.trim();
    if (trimmed.length > 0) {
      list.append(el("li", { text: trimmed }));
    }
  }
  return list;
}

interface CardOptions {
  readonly context: AppContext;
  readonly card: StudyCard;
  readonly index: number;
  readonly batchSize: number;
  readonly settings: StudyQueue["settings"];
  readonly onAnswer: (correct: boolean) => Promise<void>;
  readonly onNext: () => void;
}

interface AnswerUi {
  readonly element: HTMLElement;
}

function choiceUi(
  exercise: ExerciseDefinition,
  onResponse: (response: ExerciseResponse) => void,
): AnswerUi {
  const answer = exercise.answer;
  if (answer.kind !== "choice") {
    throw new TypeError("Choice UI requires a choice exercise.");
  }
  const form = el("form", { className: "answer-form" });
  const fieldset = el("fieldset", { className: "form-fieldset" });
  const groupName = `exercise-${exercise.id.replace(/[^\w-]/gu, "-")}`;
  const multiple = answer.correctChoiceIds.length > 1;
  fieldset.append(el("legend", { text: "Choose an answer" }));
  for (const [index, choice] of (exercise.choices ?? []).entries()) {
    const input = el("input", {
      attributes: {
        type: multiple ? "checkbox" : "radio",
        name: groupName,
        value: choice.id,
        id: `${groupName}-${index + 1}`,
      },
    });
    fieldset.append(
      el("label", { className: "choice-option" }, [
        input,
        el("span", { text: choice.label }),
      ]),
    );
  }
  const submit = el("button", {
    className: "button",
    text: "Submit answer",
    attributes: { type: "submit" },
  });
  form.append(fieldset, el("div", { className: "button-row" }, [submit]));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const choiceIds = [
      ...form.querySelectorAll<HTMLInputElement>("input:checked"),
    ].map((input) => input.value);
    onResponse({ kind: "choice", choiceIds });
  });
  return { element: form };
}

function matchingUi(
  exercise: ExerciseDefinition,
  onResponse: (response: ExerciseResponse) => void,
): AnswerUi {
  const answer = exercise.answer;
  if (answer.kind !== "matching") {
    throw new TypeError("Matching UI requires a matching exercise.");
  }
  const pairs = exercise.pairs ?? answer.pairs;
  const options = [
    ...new Set(exercise.rightOptions ?? pairs.map((pair) => pair.right)),
  ];
  const form = el("form", { className: "answer-form" });
  const fieldset = el("fieldset", { className: "form-fieldset" });
  fieldset.append(el("legend", { text: "Match each item" }));
  const selects: {
    readonly pairId: string;
    readonly select: HTMLSelectElement;
  }[] = [];
  for (const [index, pair] of pairs.entries()) {
    const select = el("select", { className: "form-input" });
    select.append(el("option", { text: "Choose…", attributes: { value: "" } }));
    for (const option of options) {
      select.append(
        el("option", { text: option, attributes: { value: option } }),
      );
    }
    const id = `match-${exercise.id}-${index + 1}`.replace(/[^\w-]/gu, "-");
    select.setAttribute("id", id);
    selects.push({ pairId: pair.id, select });
    fieldset.append(
      el("div", { className: "match-row" }, [
        el("label", {
          className: "form-field__label",
          text: pair.left,
          attributes: { for: id },
        }),
        select,
      ]),
    );
  }
  const submit = el("button", {
    className: "button",
    text: "Submit answer",
    attributes: { type: "submit" },
  });
  form.append(fieldset, el("div", { className: "button-row" }, [submit]));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    onResponse({
      kind: "matching",
      matches: selects.map(({ pairId, select }) => ({
        pairId,
        right: select.value,
      })),
    });
  });
  return { element: form };
}

function orderUi(
  exercise: ExerciseDefinition,
  onResponse: (response: ExerciseResponse) => void,
): AnswerUi {
  const tokens = exercise.tokens ?? [];
  const selected: number[] = [];
  const form = el("form", { className: "answer-form" });
  const bank = el("div", {
    className: "token-bank",
    attributes: { role: "group", "aria-label": "Available parts" },
  });
  const sequence = el("ol", { className: "token-sequence" });
  const submit = el("button", {
    className: "button",
    text: "Submit answer",
    attributes: { type: "submit" },
  });

  const render = (): void => {
    bank.replaceChildren(
      ...tokens.map((token, index) => {
        const button = el("button", {
          className: "button button--small button--secondary",
          text: token,
          attributes: { type: "button" },
        });
        button.disabled = selected.includes(index);
        button.addEventListener("click", () => {
          selected.push(index);
          render();
        });
        return button;
      }),
    );
    sequence.replaceChildren(
      ...selected.map((tokenIndex, position) => {
        const token = tokens[tokenIndex] ?? "";
        const remove = el("button", {
          className: "button button--small button--secondary",
          text: token,
          attributes: {
            type: "button",
            "aria-label": `Remove ${token} from position ${position + 1}`,
          },
        });
        remove.addEventListener("click", () => {
          selected.splice(position, 1);
          render();
        });
        return el("li", {}, [remove]);
      }),
    );
    submit.disabled = selected.length !== tokens.length;
  };

  form.append(
    el("p", { className: "drill-label", text: "Your sentence" }),
    sequence,
    bank,
    el("div", { className: "button-row" }, [submit]),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    onResponse({
      kind: "order",
      tokens: selected.map((index) => tokens[index] ?? ""),
    });
  });
  render();
  return { element: form };
}

function textUi(
  exercise: ExerciseDefinition,
  language: LanguageModule,
  settings: StudyQueue["settings"],
): AnswerUi & {
  readonly check: (value: string) => boolean;
  readonly convert: (value: string) => { display: string; complete: string };
} {
  const converted = usesConvertedInput(exercise);
  const lang = language.id;
  const hintId = `study-hint-${exercise.id}`.replace(/[^\w-]/gu, "-");
  const input = el("input", {
    className: "form-input drill-input",
    attributes: {
      id: "study-answer",
      name: "study-answer",
      type: "text",
      autocomplete: "off",
      autocapitalize: "off",
      spellcheck: "false",
      enterkeyhint: "done",
      "aria-describedby": hintId,
      ...(converted ? { lang } : {}),
    },
  });
  const submit = el("button", {
    className: "button",
    text: settings.autoSubmission ? "Reveal answer" : "Submit answer",
    attributes: { type: "submit" },
  });
  const form = el("form", { className: "answer-form" });
  form.append(
    el("label", {
      className: "form-field__label",
      text: converted ? "Reading" : "Answer",
      attributes: { for: "study-answer" },
    }),
    input,
    el("p", {
      className: "form-field__hint",
      text: converted
        ? settings.autoSubmission
          ? `Type the reading${language.convertInput === undefined ? "" : " in romaji or kana"}. Enter reveals the answer.`
          : `Type the reading${language.convertInput === undefined ? "" : " in romaji or kana"}, then submit or press Enter.`
        : settings.autoSubmission
          ? "Type the answer. Enter reveals the answer."
          : "Type the answer, then submit or press Enter.",
      attributes: { id: hintId },
    }),
    el("div", { className: "button-row" }, [submit]),
  );

  const check = (value: string): boolean =>
    evaluateExercise(exercise, { kind: "text", value }, language).correct;
  const state = createAnswerInputState(language);
  const convert = (value: string): { display: string; complete: string } =>
    converted ? state.convert(value) : { display: value, complete: value };

  return { element: form, check, convert };
}

/**
 * Renders one exercise by its answer shape. Typed and audio exercises keep the
 * original romaji-to-kana auto-submission behavior; other interactions submit
 * explicitly and then reveal the answer.
 */
export function createExerciseCard(options: CardOptions): HTMLElement {
  pauseAllAudio();
  const { card, context, settings } = options;
  // A study set can contain collections from more than one language. Answer
  // checking, input conversion, and furigana follow the item's language, not
  // whichever language happens to be active in the interface.
  const language = findLanguage(card.languageId);
  const exercise = card.exercise;
  const promptId = `study-prompt-${card.itemId}`.replace(/[^\w-]/gu, "-");
  const cardElement = el("article", {
    className: "drill-card",
    attributes: { "aria-labelledby": promptId },
  });

  let answered = false;
  let composing = false;
  let revealedKeyListener: ((event: KeyboardEvent) => void) | null = null;

  const removeRevealedKeyListener = (): void => {
    if (revealedKeyListener !== null) {
      window.removeEventListener("keydown", revealedKeyListener);
      revealedKeyListener = null;
    }
  };

  const feedback = el("p", { className: "drill-feedback" });
  feedback.hidden = true;

  const next = el("button", {
    className: "button",
    text: "Next card",
    attributes: { type: "button" },
  });
  next.hidden = true;
  let retrySave: (() => void) | null = null;
  next.addEventListener("click", () => {
    if (retrySave !== null) {
      retrySave();
      return;
    }
    removeRevealedKeyListener();
    options.onNext();
  });

  const saveError = el("p", {
    className: "form-error",
    attributes: { role: "alert" },
  });
  saveError.hidden = true;

  const revealed = el("div", { className: "revealed-answer" });
  revealed.hidden = true;
  revealed.append(
    el("p", { className: "drill-label", text: "Answer" }),
    answerChips(expectedAnswers(exercise), language.id),
  );
  if (card.meaning.trim().length > 0) {
    revealed.append(
      el("p", { className: "drill-label", text: "Meaning" }),
      meaningItems(card),
    );
  }
  if (exercise.explanation !== undefined) {
    revealed.append(
      el("p", { className: "drill-label", text: "Explanation" }),
      el("p", { className: "drill-explanation", text: exercise.explanation }),
    );
  }

  const answerArea = el("div", { className: "answer-area" });

  const reveal = (): void => {
    answerArea.hidden = true;
    revealed.hidden = false;
    next.hidden = false;
    feedback.hidden = false;
    cardElement.classList.add("is-answered");
    if (revealedKeyListener === null) {
      revealedKeyListener = (event: KeyboardEvent): void => {
        if (
          event.key !== "Enter" ||
          event.isComposing ||
          event.keyCode === 229 ||
          event.defaultPrevented ||
          next.disabled
        ) {
          return;
        }
        const target = event.target;
        if (
          target instanceof Element &&
          target !== next &&
          target.closest(
            "a[href], button, input, select, textarea, [contenteditable='true']",
          ) !== null
        ) {
          return;
        }
        if (!cardElement.isConnected) {
          removeRevealedKeyListener();
          return;
        }
        event.preventDefault();
        next.click();
      };
      window.addEventListener("keydown", revealedKeyListener);
    }
    next.focus();
  };

  const finish = (correct: boolean): void => {
    if (answered) {
      return;
    }
    answered = true;
    for (const control of cardElement.querySelectorAll<
      | HTMLInputElement
      | HTMLSelectElement
      | HTMLTextAreaElement
      | HTMLButtonElement
    >("input, select, textarea, button")) {
      // Reference actions do not answer the exercise and stay usable after
      // submission so learners can look up words in the passage.
      if (control !== next && control.dataset.referenceAction !== "true") {
        control.disabled = true;
      }
    }
    feedback.hidden = false;
    feedback.textContent = correct
      ? "Correct"
      : "Not quite. The answer is shown below.";
    feedback.dataset.tone = correct ? "correct" : "incorrect";
    cardElement.classList.add(correct ? "is-correct" : "is-incorrect");

    const advanceImmediately = correct && !settings.showDefinitionAfterCorrect;
    if (!advanceImmediately) {
      reveal();
    }
    next.disabled = true;

    // A failed save must not advance: the answer would be lost without a
    // retry. Keep the card on screen and turn Next into a retry control.
    const attemptSave = (): void => {
      retrySave = null;
      saveError.hidden = true;
      next.disabled = true;
      next.textContent = "Next card";

      void options.onAnswer(correct).then(
        () => {
          next.disabled = false;
          if (advanceImmediately) {
            removeRevealedKeyListener();
            options.onNext();
          }
        },
        (error: unknown) => {
          retrySave = attemptSave;
          reveal();
          next.textContent = "Retry saving";
          next.disabled = false;
          saveError.textContent = `${describeError(error)} Your answer was not saved. Retry before continuing.`;
          saveError.hidden = false;
          next.focus();
        },
      );
    };

    attemptSave();
  };

  const respond = (response: ExerciseResponse): void => {
    finish(evaluateExercise(exercise, response, language).correct);
  };

  if (exercise.answer.kind === "reveal") {
    const show = el("button", {
      className: "button",
      text: "Show answer",
      attributes: { type: "button" },
    });
    const grade = el("div", { className: "button-row" });
    grade.hidden = true;
    const knew = el("button", {
      className: "button",
      text: "I knew it",
      attributes: { type: "button" },
    });
    const missed = el("button", {
      className: "button button--secondary",
      text: "Missed it",
      attributes: { type: "button" },
    });
    knew.addEventListener("click", () => finish(true));
    missed.addEventListener("click", () => finish(false));
    grade.append(knew, missed);
    show.addEventListener("click", () => {
      answerArea.hidden = true;
      revealed.hidden = false;
      grade.hidden = false;
      knew.focus();
    });
    answerArea.append(show);
    revealed.append(grade);
  } else if (exercise.answer.kind === "choice") {
    answerArea.append(choiceUi(exercise, respond).element);
  } else if (exercise.answer.kind === "matching") {
    answerArea.append(matchingUi(exercise, respond).element);
  } else if (exercise.answer.kind === "order") {
    answerArea.append(orderUi(exercise, respond).element);
  } else {
    const audio = (exercise.media ?? []).filter(
      (reference) => reference.kind === "audio",
    );
    if (audio.length > 0) {
      const slot = el("div", { className: "audio-player-slot" });
      answerArea.append(slot);
      void Promise.all(
        audio.map((reference) =>
          context.media.resolve(reference, exercise.collectionId),
        ),
      )
        .then((urls) => {
          const clips = urls.flatMap((url, index) =>
            url === undefined
              ? []
              : [
                  {
                    url,
                    label: audio[index]?.alt ?? "Exercise audio",
                  },
                ],
          );
          if (clips.length === 0) {
            slot.append(
              el("p", {
                className: "form-error",
                text: "The exercise audio is unavailable.",
                attributes: { role: "alert" },
              }),
            );
            return;
          }
          slot.replaceChildren(
            ...clips.map((clip) =>
              createAudioPlayer({
                sources: [clip.url],
                label: clip.label,
              }),
            ),
          );
        })
        .catch((error: unknown) => {
          slot.replaceChildren(
            el("p", {
              className: "form-error",
              text: `The exercise audio could not be loaded. ${describeError(error)}`,
              attributes: { role: "alert" },
            }),
          );
        });
    }
    const text = textUi(exercise, language, settings);
    const input = text.element.querySelector<HTMLInputElement>("#study-answer");
    const convert = (): void => {
      if (input === null || answered || composing) {
        return;
      }
      const { display, complete } = text.convert(input.value);
      if (display !== input.value) {
        input.value = display;
        input.setSelectionRange(display.length, display.length);
      }
      if (
        settings.autoSubmission &&
        complete.trim().length > 0 &&
        text.check(complete)
      ) {
        finish(true);
      }
    };
    if (input !== null) {
      input.addEventListener("compositionstart", () => {
        composing = true;
      });
      input.addEventListener("compositionend", () => {
        composing = false;
        convert();
      });
      input.addEventListener("input", convert);
      text.element.addEventListener("submit", (event) => {
        event.preventDefault();
        if (answered) {
          return;
        }
        if (settings.autoSubmission) {
          finish(false);
        } else {
          finish(text.check(text.convert(input.value).complete));
        }
      });
    }
    answerArea.append(text.element);
  }

  if (exercise.hint !== undefined && exercise.hint.trim().length > 0) {
    answerArea.prepend(
      el("p", { className: "form-field__hint", text: exercise.hint }),
    );
  }

  const meta: Node[] = [
    el("p", {
      className: "drill-card__count",
      text: `Card ${String(options.index + 1).padStart(2, "0")} of ${options.batchSize}`,
    }),
  ];
  if (card.level !== undefined) {
    meta.push(el("p", { className: "drill-level", text: card.level }));
  }
  if (card.seen) {
    meta.push(
      el("p", {
        className: "drill-seen",
        text:
          card.previousStatus === "incorrect"
            ? "Review · missed last time"
            : "Review",
      }),
    );
  }

  const prompt = el("h2", {
    className: "drill-card__prompt",
    attributes: {
      id: promptId,
      lang: language.id,
    },
  });
  if (exercise.promptFurigana === undefined) {
    prompt.textContent = exercise.prompt;
  } else {
    prompt.append(furiganaFragment(exercise.promptFurigana, language));
  }

  const passage =
    exercise.passage === undefined
      ? undefined
      : el("section", { className: "drill-passage" }, [
          el("p", { className: "drill-label", text: "Passage" }),
          (() => {
            const text = el("p", {
              className: "drill-passage__text",
              attributes: { lang: language.id },
            });
            let showFurigana = true;
            const renderPassage = (): void => {
              text.replaceChildren(
                furiganaFragment(
                  showFurigana
                    ? (exercise.passageFurigana ?? exercise.passage ?? "")
                    : (exercise.passage ?? ""),
                  language,
                ),
              );
            };
            renderPassage();

            const toggle = el("input", {
              attributes: { type: "checkbox", checked: "" },
            });
            toggle.addEventListener("change", () => {
              showFurigana = toggle.checked;
              renderPassage();
            });
            const lookup = el("button", {
              className: "button button--secondary",
              text: "Look up selection",
              attributes: {
                type: "button",
                "data-reference-action": "true",
              },
            });
            lookup.addEventListener("click", () => {
              const selected = window.getSelection()?.toString().trim() ?? "";
              const query = selected.length > 0 ? selected : exercise.prompt;
              window.location.hash = `#/dictionary?q=${encodeURIComponent(query)}`;
            });
            const controls = el(
              "div",
              { className: "drill-passage__controls" },
              [
                el("label", { className: "checkbox" }, [
                  toggle,
                  " Show furigana",
                ]),
                lookup,
              ],
            );
            const wrapper = el("div");
            wrapper.append(text, controls);
            return wrapper;
          })(),
        ]);

  cardElement.append(
    el("div", { className: "drill-card__topline" }, meta),
    prompt,
    el("p", { className: "drill-instructions", text: exercise.instructions }),
    ...(passage === undefined ? [] : [passage]),
    answerArea,
    revealed,
    feedback,
    saveError,
    next,
  );

  return cardElement;
}
