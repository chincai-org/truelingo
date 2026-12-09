import type { ContentManifestEntry } from "../types";

export const conjugationCoreMetadata = {
  id: "ja-conjugation-core",
  languageId: "ja",
  category: "conjugation",
  name: "Core Conjugation",
  description:
    "Godan, ichidan, irregular verbs, and i/na-adjectives across the forms used in everyday Japanese.",
  version: "1.0.0",
  contentPath: "builtin/conjugation-core",
  itemCount: 219,
} as const satisfies ContentManifestEntry;
