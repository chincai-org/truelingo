import type { ContentCollection, KanaLearningItem } from "../types";
import { createKatakanaCollection } from "./kana-chart";
import { katakanaChartMetadata } from "./kana-chart.meta";

export const katakanaChartCollection: ContentCollection<KanaLearningItem> =
  createKatakanaCollection(katakanaChartMetadata);
