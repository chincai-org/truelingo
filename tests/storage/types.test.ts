import { describe, expect, it } from "vitest";
import { isJsonValue } from "../../src/storage/types";

describe("isJsonValue", () => {
  it("accepts JSON-compatible values", () => {
    expect(isJsonValue(null)).toBe(true);
    expect(isJsonValue("text")).toBe(true);
    expect(isJsonValue(0)).toBe(true);
    expect(isJsonValue(-1.5)).toBe(true);
    expect(isJsonValue(false)).toBe(true);
    expect(isJsonValue([1, "two", null, { three: true }])).toBe(true);
    expect(isJsonValue({ nested: { array: [1, 2, 3] } })).toBe(true);
  });

  it("rejects values that JSON cannot represent", () => {
    expect(isJsonValue(undefined)).toBe(false);
    expect(isJsonValue(Number.NaN)).toBe(false);
    expect(isJsonValue(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isJsonValue(() => undefined)).toBe(false);
    expect(isJsonValue(1n)).toBe(false);
    expect(isJsonValue(new Date())).toBe(false);
    expect(isJsonValue(new Map())).toBe(false);
    expect(isJsonValue({ nested: [undefined] })).toBe(false);
  });

  it("accepts shared references that JSON can duplicate", () => {
    const shared = { value: 1 };
    expect(isJsonValue({ first: shared, second: shared })).toBe(true);
  });

  it("rejects cyclic structures without recursing forever", () => {
    const object: Record<string, unknown> = {};
    object.self = object;
    expect(isJsonValue(object)).toBe(false);

    const array: unknown[] = [];
    array.push(array);
    expect(isJsonValue(array)).toBe(false);
  });
});
