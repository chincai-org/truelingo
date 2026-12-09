import { describeError } from "../core/errors";
import { el } from "./dom";

export interface AsyncSectionOptions<T> {
  readonly container: HTMLElement;
  readonly load: () => Promise<T>;
  readonly render: (value: T) => Node;
  readonly loadingText?: string;
}

/**
 * Fills a container once its asynchronous data arrives. Views stay
 * synchronous, which keeps the hash router unchanged.
 */
export function loadSection<T>(options: AsyncSectionOptions<T>): void {
  options.container.setAttribute("aria-busy", "true");
  options.container.replaceChildren(
    el("p", {
      className: "muted",
      text: options.loadingText ?? "Loading…",
      attributes: { role: "status", "aria-live": "polite" },
    }),
  );

  void options
    .load()
    .then((value) => {
      options.container.replaceChildren(options.render(value));
    })
    .catch((error: unknown) => {
      options.container.replaceChildren(
        el("p", {
          className: "form-error",
          text: describeError(error),
          attributes: { role: "alert" },
        }),
      );
    })
    .finally(() => {
      options.container.removeAttribute("aria-busy");
    });
}
