import type { LanguageModule } from "../languages/types";
import { el } from "./dom";

/**
 * Builds ruby annotations from a language module. Content is always inserted as
 * text nodes, so imported furigana strings cannot inject markup.
 */
export function furiganaFragment(
  text: string,
  language: LanguageModule,
): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const segments = language.parseFurigana?.(text) ?? [{ text }];
  for (const segment of segments) {
    if (segment.reading === undefined) {
      fragment.append(document.createTextNode(segment.text));
      continue;
    }
    const ruby = el("ruby", {}, [
      document.createTextNode(segment.text),
      el("rt", { text: segment.reading }),
    ]);
    fragment.append(ruby);
  }
  return fragment;
}
