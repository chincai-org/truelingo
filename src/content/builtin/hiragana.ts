import type { ContentCollection, KanaLearningItem } from "../types";
import { createHiraganaCollection } from "./kana-chart";
import { hiraganaChartMetadata } from "./kana-chart.meta";

export const hiraganaChartCollection: ContentCollection<KanaLearningItem> =
  createHiraganaCollection(hiraganaChartMetadata);
