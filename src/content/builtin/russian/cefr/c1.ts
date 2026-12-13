import { russianCefrMetadata } from "../meta";
import c1Raw from "./c1.json?raw";
import { createCefrCollection } from "./collection";

export const russianC1Collection = createCefrCollection(
  c1Raw,
  "C1",
  russianCefrMetadata.C1,
);
