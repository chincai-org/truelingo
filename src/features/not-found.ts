import type { RouteContext } from "../core/router";
import { link } from "../ui/dom";
import { createPage } from "../ui/page";

export function createNotFoundView(context: RouteContext): HTMLElement {
  return createPage({
    eyebrow: "404",
    title: "Page not found",
    intro: `The route "${context.path}" does not exist.`,
    children: [link("#/", "Return to dashboard", "button")],
  });
}
