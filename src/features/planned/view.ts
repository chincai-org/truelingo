import { createPage } from "../../ui/page";

interface PlannedViewOptions {
  readonly eyebrow: string;
  readonly title: string;
  readonly intro: string;
  readonly phase: string;
}

export function createPlannedView(options: PlannedViewOptions): HTMLElement {
  return createPage({
    eyebrow: options.eyebrow,
    title: options.title,
    intro: options.intro,
    children: [createStatusPanel(options.phase)],
  });
}

function createStatusPanel(phase: string): HTMLElement {
  const panel = document.createElement("section");
  panel.className = "notice notice--info";

  const title = document.createElement("h2");
  title.className = "notice__title";
  title.textContent = "Not implemented yet";

  const text = document.createElement("p");
  text.className = "notice__text";
  text.textContent = `This area is scheduled for ${phase}. The navigation route exists so the shell and router can be verified without pretending the workflow is complete.`;

  panel.append(title, text);
  return panel;
}
