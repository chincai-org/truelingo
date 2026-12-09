import { describe, expect, it } from "vitest";
import {
  getPlaybackRate,
  normalizePlaybackRate,
  setPlaybackRate,
} from "../../src/media/playback";

describe("audio playback rate", () => {
  it("accepts only the supported rates", () => {
    expect(normalizePlaybackRate(0.5)).toBe(0.5);
    expect(normalizePlaybackRate("1.25")).toBe(1.25);
    expect(normalizePlaybackRate(0.8)).toBe(1);
    expect(normalizePlaybackRate("fast")).toBe(1);
    expect(normalizePlaybackRate(undefined)).toBe(1);
  });

  it("updates the shared session preference", () => {
    expect(getPlaybackRate()).toBe(1);
    expect(setPlaybackRate(1.5)).toBe(1.5);
    expect(getPlaybackRate()).toBe(1.5);
    setPlaybackRate(1);
  });
});
