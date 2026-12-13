import { russianCefrMetadata } from "../meta";
import b1Raw from "./b1.json?raw";
import { createCefrCollection } from "./collection";

export const russianB1Collection = createCefrCollection(
  b1Raw,
  "B1",
  russianCefrMetadata.B1,
);
