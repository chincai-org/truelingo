import { createJlptCollection } from "./collection";
import { jlptCollectionMeta } from "./meta";
import n1Raw from "./n1.json?raw";

export const n1Collection = createJlptCollection(
  n1Raw,
  "N1",
  jlptCollectionMeta.N1,
);
