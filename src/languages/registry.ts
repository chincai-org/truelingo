import { japaneseLanguage } from "./japanese";
import { russianLanguage } from "./russian";
import type { LanguageModule } from "./types";

/**
 * Languages a learner can choose between. The active one is selected in the UI
 * and resolved at boot; nothing outside a language module assumes Japanese.
 */
export const AVAILABLE_LANGUAGES: readonly LanguageModule[] = [
  japaneseLanguage,
  russianLanguage,
];

export const DEFAULT_LANGUAGE_ID = japaneseLanguage.id;

const byId = new Map(
  AVAILABLE_LANGUAGES.map((language) => [language.id, language]),
);

/** Resolves a stored or user-supplied ID, falling back to the default. */
export function findLanguage(id: string | undefined): LanguageModule {
  if (id === undefined) {
    return japaneseLanguage;
  }
  return byId.get(id) ?? japaneseLanguage;
}
