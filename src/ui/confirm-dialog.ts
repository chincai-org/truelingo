import { el } from "./dom";

export interface ConfirmDialogOptions {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly confirmLabel: string;
  readonly onConfirm: () => Promise<void>;
}

export interface ConfirmDialogHandle {
  readonly dialog: HTMLDialogElement;
  readonly open: () => void;
}

/**
 * Shared destructive-action confirmation. The dialog stays in the DOM so the
 * caller can dispose of it together with the owning view.
 */
export function createConfirmDialog(
  options: ConfirmDialogOptions,
): ConfirmDialogHandle {
  const heading = el("h2", {
    text: options.title,
    attributes: { id: `${options.id}-title` },
  });
  const confirm = el("button", {
    className: "button button--danger",
    text: options.confirmLabel,
    attributes: { value: "confirm" },
  });
  const cancel = el("button", {
    className: "button button--secondary",
    text: "Cancel",
    attributes: { value: "cancel", autofocus: "" },
  });

  const dialog = el("dialog", {
    className: "dialog",
    attributes: { "aria-labelledby": `${options.id}-title` },
  });
  dialog.append(
    el("form", { attributes: { method: "dialog" } }, [
      heading,
      el("p", { className: "muted", text: options.text }),
      el("div", { className: "dialog__actions" }, [cancel, confirm]),
    ]),
  );

  dialog.addEventListener("close", () => {
    if (dialog.returnValue === "confirm") {
      void options.onConfirm();
    }
  });

  return {
    dialog,
    open: () => {
      if (!dialog.open) {
        dialog.showModal();
      }
    },
  };
}
