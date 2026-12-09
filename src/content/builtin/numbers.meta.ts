import type { ContentManifestEntry } from "../types";

export const numbersCountersMetadata = {
  id: "ja-numbers-counters",
  languageId: "ja",
  category: "counter",
  name: "Numbers and Counters",
  description:
    "Number readings plus the counters used for people, long objects, flat objects, animals, times, dates, and money.",
  version: "1.0.0",
  contentPath: "builtin/numbers-counters",
  itemCount: 160,
} as const satisfies ContentManifestEntry;
