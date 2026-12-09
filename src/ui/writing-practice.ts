import { createUniqueId } from "../core/id";
import { el } from "./dom";

export interface WritingPracticeOptions {
  readonly character: string;
  /** Optional stroke-order image shown behind the drawing surface. */
  readonly guideUrl?: string;
}

/**
 * Freehand writing practice with a reference guide. It deliberately does not
 * grade strokes: accurate handwriting recognition requires stroke data or an
 * external service, and this application is offline-first.
 */
export function createWritingPractice(
  options: WritingPracticeOptions,
): HTMLElement {
  const statusId = createUniqueId("writing-status");
  const canvas = el("canvas", {
    className: "writing-practice__canvas",
    attributes: {
      width: "520",
      height: "520",
      tabindex: "0",
      "aria-label": `Drawing surface for ${options.character}`,
      "aria-describedby": statusId,
      "aria-roledescription": "drawing canvas",
      role: "application",
    },
  });
  const context = canvas.getContext("2d");
  const status = el("p", {
    className: "muted writing-practice__status",
    text: "Draw the character, then compare it with the guide.",
    attributes: {
      id: statusId,
      role: "status",
      "aria-live": "polite",
    },
  });

  if (context === null) {
    return el("section", { className: "panel writing-practice" }, [
      el("h3", { className: "panel__title", text: "Writing practice" }),
      el("p", {
        className: "form-error",
        text: "This browser cannot create a drawing surface.",
        attributes: { role: "alert" },
      }),
    ]);
  }

  context.lineWidth = 18;
  context.lineCap = "round";
  context.lineJoin = "round";
  const ink = (): string =>
    getComputedStyle(canvas).getPropertyValue("--writing-ink").trim() ||
    "#1e293b";
  context.strokeStyle = ink();

  let drawing = false;
  let lastX = 0;
  let lastY = 0;
  let hasInk = false;

  const point = (event: PointerEvent): { x: number; y: number } => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType === "mouse") {
      return;
    }
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    drawing = true;
    const position = point(event);
    lastX = position.x;
    lastY = position.y;
    context.strokeStyle = ink();
    context.beginPath();
    context.moveTo(lastX, lastY);
    context.lineTo(lastX + 0.01, lastY + 0.01);
    context.stroke();
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!drawing) {
      return;
    }
    event.preventDefault();
    const position = point(event);
    context.strokeStyle = ink();
    context.beginPath();
    context.moveTo(lastX, lastY);
    context.lineTo(position.x, position.y);
    context.stroke();
    lastX = position.x;
    lastY = position.y;
    hasInk = true;
    canvas.dataset.ink = "true";
  });

  const stop = (event: PointerEvent): void => {
    if (!drawing) {
      return;
    }
    drawing = false;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    status.textContent = hasInk
      ? "Compare your writing with the guide. This practice is self-assessed."
      : "Draw the character, then compare it with the guide.";
  };
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
  canvas.addEventListener("pointerleave", (event) => {
    if (drawing) {
      stop(event);
    }
  });

  const guide =
    options.guideUrl === undefined
      ? undefined
      : el("img", {
          className: "writing-practice__guide",
          attributes: {
            src: options.guideUrl,
            alt: `Stroke-order guide for ${options.character}`,
            "aria-hidden": "true",
          },
        });

  const guideToggle = el("input", {
    attributes: { type: "checkbox", checked: "" },
  });
  if (guide !== undefined) {
    guideToggle.addEventListener("change", () => {
      guide.style.opacity = guideToggle.checked ? "" : "0";
    });
  }

  const clear = el("button", {
    className: "button button--secondary",
    text: "Clear",
    attributes: { type: "button" },
  });
  clear.addEventListener("click", () => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    hasInk = false;
    delete canvas.dataset.ink;
    status.textContent = "Canvas cleared. Draw the character again.";
    canvas.focus();
  });

  const surface = el("div", { className: "writing-practice__surface" }, [
    el("div", {
      className: "writing-practice__grid",
      attributes: {
        "aria-hidden": "true",
      },
    }),
    guide,
    canvas,
  ]);

  const controls: HTMLElement[] = [];
  if (guide !== undefined) {
    controls.push(
      el("label", { className: "checkbox" }, [guideToggle, " Show guide"]),
    );
  }
  controls.push(clear);

  return el("section", { className: "panel writing-practice" }, [
    el("h3", { className: "panel__title", text: "Writing practice" }),
    el("p", {
      className: "muted",
      text:
        guide === undefined
          ? `Trace ${options.character} with a finger, stylus, or pointer. This practice is self-assessed; the app does not grade handwriting.`
          : `Trace ${options.character} with a finger, stylus, or pointer. Stroke order is shown in the guide; the app does not grade handwriting.`,
    }),
    surface,
    el("div", { className: "writing-practice__controls" }, controls),
    status,
  ]);
}
