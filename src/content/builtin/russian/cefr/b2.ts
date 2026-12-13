import { russianCefrMetadata } from "../meta";
import b2Raw from "./b2.json?raw";
import { createCefrCollection } from "./collection";

export const russianB2Collection = createCefrCollection(
  b2Raw,
  "B2",
  russianCefrMetadata.B2,
);
