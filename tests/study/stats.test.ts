import { describe, expect, it } from "vitest";
import { formatAccuracy } from "../../src/study/stats";

describe("formatAccuracy", () => {
  it("uses seen cards as the denominator", () => {
    expect(formatAccuracy({ correctCards: 1, seenCards: 1 })).toBe("100%");
    expect(formatAccuracy({ correctCards: 1, seenCards: 2 })).toBe("50%");
    expect(formatAccuracy({ correctCards: 2, seenCards: 3 })).toBe("67%");
  });

  it("reports no value until a card has been seen", () => {
    expect(formatAccuracy({ correctCards: 0, seenCards: 0 })).toBe("—");
  });
});
