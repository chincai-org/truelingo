import type { ContentManifestEntry } from "../types";

export const grammarParticlesMetadata = {
  id: "ja-grammar-particles",
  languageId: "ja",
  category: "grammar",
  name: "Particles and Basic Patterns",
  description:
    "Core particles and sentence patterns with explanations, comparisons, examples, and cloze practice.",
  version: "1.0.0",
  contentPath: "builtin/grammar-particles",
  itemCount: 14,
} as const satisfies ContentManifestEntry;
