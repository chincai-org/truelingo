import { russianCefrMetadata } from "../meta";
import a2Raw from "./a2.json?raw";
import { createCefrCollection } from "./collection";

export const russianA2Collection = createCefrCollection(
  a2Raw,
  "A2",
  russianCefrMetadata.A2,
);
