import { createJlptCollection } from "./collection";
import { jlptCollectionMeta } from "./meta";
import n3Raw from "./n3.json?raw";

export const n3Collection = createJlptCollection(
  n3Raw,
  "N3",
  jlptCollectionMeta.N3,
);
