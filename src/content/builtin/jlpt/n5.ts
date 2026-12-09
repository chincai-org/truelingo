import { createJlptCollection } from "./collection";
import { jlptCollectionMeta } from "./meta";
import n5Raw from "./n5.json?raw";

export const n5Collection = createJlptCollection(
  n5Raw,
  "N5",
  jlptCollectionMeta.N5,
);
