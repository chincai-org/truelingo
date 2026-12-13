import type { ContentItem } from "../content/types";
import { findLanguage } from "../languages";
import { createSpeechController } from "../media/speech";
import { el } from "./dom";

export interface Pronouncer {
  /** Dismissible error notice to place at the top of the view. */
  readonly notice: HTMLElement;
  /** A button when the item's language has speakable text, else undefined. */
  button(item: ContentItem, label: string): HTMLButtonElement | undefined;
}

type Pronounce = (
  button: HTMLButtonElement,
  text: string,
  languageId: string,
) => void;

function speakerIcon(): SVGSVGElement {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const path = document.createElementNS(namespace, "path");
  path.setAttribute("fill", "currentColor");
  path.setAttribute(
    "d",
    "M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z",
  );
  svg.append(path);
  return svg;
}

/**
 * Shared on-device pronunciation control for dictionary results and library
 * items. The view supplies the notice element, so errors appear at the top.
 */
export function createPronouncer(): Pronouncer {
  const speech = createSpeechController();
  const notice = el("div", {
    className: "app-notice",
    attributes: { role: "alert" },
  });
  notice.hidden = true;
  const noticeText = el("p", { className: "app-notice__message" });
  const noticeClose = el("button", {
    className: "app-notice__close",
    text: "×",
    attributes: {
      type: "button",
      "aria-label": "Dismiss notification",
    },
  });
  let lastTrigger: HTMLButtonElement | undefined;
  noticeClose.addEventListener("click", () => {
    notice.hidden = true;
    if (lastTrigger?.isConnected === true) {
      lastTrigger.focus();
    }
  });
  notice.append(noticeText, noticeClose);

  const pronounce: Pronounce = (button, text, languageId) => {
    lastTrigger = button;
    notice.hidden = true;
    button.disabled = true;
    void speech
      .speak(text, languageId)
      .catch((reason: unknown) => {
        // Starting another pronunciation cancels the previous one. That is not
        // an error the learner needs to see.
        if (reason instanceof Error && reason.name === "AbortError") {
          return;
        }
        noticeText.textContent =
          reason instanceof Error
            ? reason.message
            : "Speech playback failed on this device.";
        notice.hidden = false;
      })
      .finally(() => {
        button.disabled = false;
      });
  };

  // Speech outlives the view unless the router replaces it, so stop it when
  // the learner navigates away.
  window.addEventListener("hashchange", () => speech.cancel(), {
    once: true,
  });

  return {
    notice,
    button(item, label) {
      const text = speech.supported
        ? findLanguage(item.languageId).speechText?.(item)
        : undefined;
      if (text === undefined || text.trim().length === 0) {
        return undefined;
      }
      const button = el("button", {
        className: "pronounce-button",
        attributes: {
          type: "button",
          "aria-label": `Play pronunciation for ${label}`,
        },
      });
      button.append(speakerIcon());
      button.addEventListener("click", () => {
        pronounce(button, text, item.languageId);
      });
      return button;
    },
  };
}
