import { el } from "../ui/dom";

export function createPage(options: {
  readonly eyebrow?: string;
  readonly title: string;
  readonly intro?: string;
  readonly hero?: boolean;
  readonly headerAside?: Node;
  readonly children?: readonly (Node | string)[];
}): HTMLElement {
  const copy = el("div", { className: "page-header__copy" });
  if (options.eyebrow !== undefined) {
    copy.append(
      el("p", { className: "page-header__eyebrow", text: options.eyebrow }),
    );
  }
  copy.append(
    el("h1", { className: "page-header__title", text: options.title }),
  );
  if (options.intro !== undefined) {
    copy.append(
      el("p", { className: "page-header__intro", text: options.intro }),
    );
  }

  const classes = ["page-header"];
  if (options.hero === true) {
    classes.push("page-header--hero");
  }
  if (options.headerAside !== undefined) {
    classes.push("page-header--split");
  }
  const header = el("header", { className: classes.join(" ") }, [
    copy,
    ...(options.headerAside === undefined ? [] : [options.headerAside]),
  ]);

  return el("article", { className: "page" }, [
    header,
    ...(options.children ?? []),
  ]);
}

export function createNotice(options: {
  readonly title: string;
  readonly text: string;
  readonly tone?: "info" | "warning";
}): HTMLElement {
  return el(
    "section",
    {
      className: `notice notice--${options.tone ?? "info"}`,
      attributes: { "aria-label": options.title },
    },
    [
      el("h2", { className: "notice__title", text: options.title }),
      el("p", { className: "notice__text", text: options.text }),
    ],
  );
}

export function createDefinitionList(
  entries: readonly {
    readonly label: string;
    readonly value: string;
    readonly field?: string;
  }[],
): HTMLElement {
  const list = el("dl", { className: "definition-list" });
  for (const entry of entries) {
    const value = el("dd", { text: entry.value });
    if (entry.field !== undefined) {
      value.dataset.statusField = entry.field;
    }
    list.append(
      el("div", { className: "definition-list__row" }, [
        el("dt", { text: entry.label }),
        value,
      ]),
    );
  }
  return list;
}
