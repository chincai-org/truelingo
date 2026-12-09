import { AVAILABLE_LANGUAGES } from "../languages";
import { el } from "./dom";

/**
 * First-run language chooser. Uses a native dialog so focus trapping, Escape,
 * and the backdrop come from the platform instead of custom code.
 */
export function showLanguageChooser(
  onChoose: (languageId: string) => void,
): void {
  // Plain buttons in a container: a list/listitem role here would override the
  // button role and stop screen readers announcing a choice as a button.
  const choices = el("div", { className: "language-choices" });

  const dialog = el("dialog", {
    className: "dialog",
    attributes: { "aria-labelledby": "language-choice-title" },
  });

  for (const language of AVAILABLE_LANGUAGES) {
    // The two spans have no text node between them, so without an explicit
    // label the accessible name would be "РусскийRussian".
    const button = el(
      "button",
      {
        className: "language-choice",
        attributes: {
          type: "button",
          "aria-label": `${language.nativeName} (${language.name})`,
        },
      },
      [
        el("span", {
          className: "language-choice__native",
          text: language.nativeName,
        }),
        el("span", { className: "language-choice__name", text: language.name }),
      ],
    );
    button.addEventListener("click", () => {
      dialog.close();
      onChoose(language.id);
    });
    choices.append(button);
  }

  dialog.append(
    el("div", { className: "dialog__body" }, [
      el("h2", {
        text: "Which language are you learning?",
        attributes: { id: "language-choice-title" },
      }),
      el("p", {
        className: "muted",
        text: "You can switch at any time from the header. Progress is stored separately for each language.",
      }),
      choices,
    ]),
  );

  dialog.addEventListener("close", () => {
    dialog.remove();
  });

  document.body.append(dialog);
  dialog.showModal();
}
