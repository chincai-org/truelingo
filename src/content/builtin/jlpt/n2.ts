import { createJlptCollection } from "./collection";
import { jlptCollectionMeta } from "./meta";
import n2Raw from "./n2.json?raw";

export const n2Collection = createJlptCollection(
  n2Raw,
  "N2",
  jlptCollectionMeta.N2,
);
