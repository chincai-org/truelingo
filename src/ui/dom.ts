type Child = Node | string | null | undefined;

interface ElementOptions {
  readonly className?: string;
  readonly text?: string;
  readonly attributes?: Readonly<Record<string, string>>;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElementOptions = {},
  children: readonly Child[] = [],
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);

  if (options.className !== undefined) {
    element.className = options.className;
  }

  if (options.text !== undefined) {
    element.textContent = options.text;
  }

  for (const [name, value] of Object.entries(options.attributes ?? {})) {
    element.setAttribute(name, value);
  }

  for (const child of children) {
    if (child === null || child === undefined) {
      continue;
    }
    element.append(child);
  }

  return element;
}

export function link(
  href: string,
  text: string,
  className?: string,
): HTMLAnchorElement {
  return el("a", {
    className,
    text,
    attributes: { href },
  });
}
