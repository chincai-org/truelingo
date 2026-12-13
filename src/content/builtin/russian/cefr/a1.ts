import { russianCefrMetadata } from "../meta";
import a1Raw from "./a1.json?raw";
import { createCefrCollection } from "./collection";

export const russianA1Collection = createCefrCollection(
  a1Raw,
  "A1",
  russianCefrMetadata.A1,
);
