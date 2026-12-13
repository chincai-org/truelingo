import { JLPT_LEVELS, type JlptLevel } from "../../levels";
import type { ContentManifestEntry } from "../../types";

export { JLPT_LEVELS, type JlptLevel };

const JLPT_DESCRIPTION = "Reading practice for JLPT vocabulary.";

export const jlptCollectionMeta: Readonly<
  Record<JlptLevel, ContentManifestEntry>
> = {
  N5: {
    id: "jlpt-n5",
    languageId: "ja",
    category: "vocabulary",
    level: "N5",
    name: "JLPT N5 Reading Quiz",
    description: JLPT_DESCRIPTION,
    version: "1.0.0",
    contentPath: "builtin/jlpt/n5",
    itemCount: 218,
  },
  N4: {
    id: "jlpt-n4",
    languageId: "ja",
    category: "vocabulary",
    level: "N4",
    name: "JLPT N4 Reading Quiz",
    description: JLPT_DESCRIPTION,
    version: "1.0.0",
    contentPath: "builtin/jlpt/n4",
    itemCount: 390,
  },
  N3: {
    id: "jlpt-n3",
    languageId: "ja",
    category: "vocabulary",
    level: "N3",
    name: "JLPT N3 Reading Quiz",
    description: JLPT_DESCRIPTION,
    version: "1.0.0",
    contentPath: "builtin/jlpt/n3",
    itemCount: 1251,
  },
  N2: {
    id: "jlpt-n2",
    languageId: "ja",
    category: "vocabulary",
    level: "N2",
    name: "JLPT N2 Reading Quiz",
    description: JLPT_DESCRIPTION,
    version: "1.0.0",
    contentPath: "builtin/jlpt/n2",
    itemCount: 1291,
  },
  N1: {
    id: "jlpt-n1",
    languageId: "ja",
    category: "vocabulary",
    level: "N1",
    name: "JLPT N1 Reading Quiz",
    description: JLPT_DESCRIPTION,
    version: "1.0.0",
    contentPath: "builtin/jlpt/n1",
    itemCount: 2171,
  },
};

export const jlptManifestEntries: readonly ContentManifestEntry[] =
  JLPT_LEVELS.map((level) => jlptCollectionMeta[level]);
