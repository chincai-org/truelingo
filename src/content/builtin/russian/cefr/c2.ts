import { russianCefrMetadata } from "../meta";
import c2Raw from "./c2.json?raw";
import { createCefrCollection } from "./collection";

export const russianC2Collection = createCefrCollection(
  c2Raw,
  "C2",
  russianCefrMetadata.C2,
);
