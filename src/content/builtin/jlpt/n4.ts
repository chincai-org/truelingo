import { createJlptCollection } from "./collection";
import { jlptCollectionMeta } from "./meta";
import n4Raw from "./n4.json?raw";

export const n4Collection = createJlptCollection(
  n4Raw,
  "N4",
  jlptCollectionMeta.N4,
);
