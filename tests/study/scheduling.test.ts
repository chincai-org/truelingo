import { describe, expect, it } from "vitest";
import { scheduleReview } from "../../src/study/scheduling";
import { normalizeStudySettings } from "../../src/study/settings";
import {
  DEFAULT_STUDY_SETTINGS,
  type StudySettings,
} from "../../src/study/types";

const NOW = Date.parse("2026-01-01T00:00:00.000Z");
const DAY = 86_400_000;
const MINUTE = 60_000;

function settings(overrides: Partial<StudySettings> = {}): StudySettings {
  return { ...DEFAULT_STUDY_SETTINGS, ...overrides };
}

describe("study settings normalization", () => {
  it("fills every default", () => {
    expect(normalizeStudySettings(undefined)).toEqual(DEFAULT_STUDY_SETTINGS);
    expect(normalizeStudySettings({ reviewMode: "simple" })).toEqual({
      ...DEFAULT_STUDY_SETTINGS,
      reviewMode: "simple",
    });
  });

  it("defaults and validates the exercise type", () => {
    expect(normalizeStudySettings(undefined).exerciseType).toBe("typed");
    expect(
      normalizeStudySettings({ exerciseType: "multiple-choice" }).exerciseType,
    ).toBe("multiple-choice");
    expect(
      normalizeStudySettings({ exerciseType: "not-an-exercise" }).exerciseType,
    ).toBe("typed");
  });

  it("accepts known values and rejects unknown modes and behaviors", () => {
    expect(
      normalizeStudySettings({
        reviewMode: "wrong_only",
        correctBehavior: "constant",
        wrongBehavior: "never",
      }),
    ).toMatchObject({
      reviewMode: "wrong_only",
      correctBehavior: "constant",
      wrongBehavior: "never",
    });

    expect(
      normalizeStudySettings({
        reviewMode: "nonsense",
        correctBehavior: "nonsense",
        wrongBehavior: "nonsense",
      }),
    ).toMatchObject({
      reviewMode: "srs",
      correctBehavior: "never",
      wrongBehavior: "next_session",
    });
  });

  it("clamps delays and rounds them", () => {
    expect(
      normalizeStudySettings({
        wrongRetryMinutes: 0,
        correctDelayMinutes: -4,
        wrongDelayMinutes: 2.6,
      }),
    ).toMatchObject({
      wrongRetryMinutes: 1,
      correctDelayMinutes: 1,
      wrongDelayMinutes: 3,
    });
  });

  it("caps delays at the form maxima", () => {
    expect(
      normalizeStudySettings({
        wrongRetryMinutes: 1e308,
        correctDelayMinutes: 1e308,
        wrongDelayMinutes: 1e308,
      }),
    ).toMatchObject({
      wrongRetryMinutes: 1440,
      correctDelayMinutes: 10080,
      wrongDelayMinutes: 10080,
    });
  });
});

describe("srs scheduling", () => {
  it("schedules the first correct review one day out", () => {
    const result = scheduleReview(undefined, true, settings(), NOW);

    expect(result).toEqual({
      status: "correct",
      dueAt: new Date(NOW + DAY).toISOString(),
      intervalDays: 1,
      easeFactor: 2.5,
      repetitions: 1,
      lapses: 0,
      deferredNextSession: false,
    });
  });

  it("schedules the second correct review three days out", () => {
    const result = scheduleReview(
      {
        dueAt: new Date(NOW).toISOString(),
        intervalDays: 1,
        easeFactor: 2.5,
        repetitions: 1,
        lapses: 0,
        deferredNextSession: false,
      },
      true,
      settings(),
      NOW,
    );

    expect(result.intervalDays).toBe(3);
    expect(result.repetitions).toBe(2);
    expect(result.dueAt).toBe(new Date(NOW + 3 * DAY).toISOString());
  });

  it("multiplies later intervals by the stored ease factor", () => {
    const result = scheduleReview(
      {
        dueAt: new Date(NOW).toISOString(),
        intervalDays: 3,
        easeFactor: 2.5,
        repetitions: 2,
        lapses: 0,
        deferredNextSession: false,
      },
      true,
      settings(),
      NOW,
    );

    expect(result.intervalDays).toBe(8);
    expect(result.dueAt).toBe(new Date(NOW + 8 * DAY).toISOString());
    expect(result.repetitions).toBe(3);
    expect(result.easeFactor).toBe(2.5);
  });

  it("never lowers the interval below one day", () => {
    const result = scheduleReview(
      {
        dueAt: new Date(NOW).toISOString(),
        intervalDays: 0,
        easeFactor: 1.3,
        repetitions: 4,
        lapses: 1,
        deferredNextSession: false,
      },
      true,
      settings(),
      NOW,
    );

    expect(result.intervalDays).toBe(1);
  });

  it("resets repetitions and lowers ease on an incorrect answer", () => {
    const result = scheduleReview(
      {
        dueAt: new Date(NOW).toISOString(),
        intervalDays: 8,
        easeFactor: 2.5,
        repetitions: 3,
        lapses: 1,
        deferredNextSession: false,
      },
      false,
      settings(),
      NOW,
    );

    expect(result).toEqual({
      status: "incorrect",
      dueAt: new Date(NOW + 10 * MINUTE).toISOString(),
      intervalDays: 0,
      easeFactor: 2.3,
      repetitions: 0,
      lapses: 2,
      deferredNextSession: false,
    });
  });

  it("caps huge imported intervals and ease before date math", () => {
    const result = scheduleReview(
      {
        dueAt: null,
        intervalDays: 1e308,
        easeFactor: 1e308,
        repetitions: 3,
        lapses: 0,
        deferredNextSession: false,
      },
      true,
      settings(),
      NOW,
    );

    expect(Number.isFinite(result.intervalDays)).toBe(true);
    expect(Number.isFinite(result.easeFactor)).toBe(true);
    expect(result.dueAt).not.toBeNull();
    expect(Number.isNaN(Date.parse(result.dueAt ?? ""))).toBe(false);
  });

  it("floors the ease factor at 1.3", () => {
    const result = scheduleReview(
      {
        dueAt: new Date(NOW).toISOString(),
        intervalDays: 1,
        easeFactor: 1.4,
        repetitions: 1,
        lapses: 0,
        deferredNextSession: false,
      },
      false,
      settings(),
      NOW,
    );

    expect(result.easeFactor).toBe(1.3);
  });

  it("uses the retry delay for a first incorrect answer", () => {
    const result = scheduleReview(undefined, false, settings(), NOW);

    expect(result).toMatchObject({
      status: "incorrect",
      dueAt: new Date(NOW + 10 * MINUTE).toISOString(),
      easeFactor: 2.3,
      repetitions: 0,
      lapses: 1,
    });
  });

  it("clamps a configured retry delay to at least one minute", () => {
    const result = scheduleReview(
      undefined,
      false,
      settings({ wrongRetryMinutes: 0 }),
      NOW,
    );

    expect(result.dueAt).toBe(new Date(NOW + MINUTE).toISOString());
  });

  it("caps a huge imported retry delay instead of throwing", () => {
    const result = scheduleReview(
      undefined,
      false,
      settings({ wrongRetryMinutes: 1e308 }),
      NOW,
    );

    expect(result.dueAt).toBe(new Date(NOW + 1440 * MINUTE).toISOString());
  });
});

describe("simple review scheduling", () => {
  const simple = settings({ reviewMode: "simple" });

  it("never returns after a correct answer", () => {
    const result = scheduleReview(
      undefined,
      true,
      { ...simple, correctBehavior: "never" },
      NOW,
    );

    expect(result).toMatchObject({
      status: "correct",
      dueAt: null,
      intervalDays: 0,
      deferredNextSession: false,
    });
  });

  it("defers a correct answer to the next session", () => {
    const result = scheduleReview(
      undefined,
      true,
      { ...simple, correctBehavior: "next_session" },
      NOW,
    );

    expect(result).toMatchObject({
      dueAt: null,
      deferredNextSession: true,
    });
  });

  it("returns a correct answer the next day", () => {
    const result = scheduleReview(
      undefined,
      true,
      { ...simple, correctBehavior: "next_day" },
      NOW,
    );

    expect(result.dueAt).toBe(new Date(NOW + DAY).toISOString());
    expect(result.deferredNextSession).toBe(false);
  });

  it("returns a correct answer after the configured delay", () => {
    const result = scheduleReview(
      undefined,
      true,
      {
        ...simple,
        correctBehavior: "constant",
        correctDelayMinutes: 7,
      },
      NOW,
    );

    expect(result.dueAt).toBe(new Date(NOW + 7 * MINUTE).toISOString());
  });

  it("caps a huge imported correct delay instead of throwing", () => {
    const result = scheduleReview(
      undefined,
      true,
      {
        ...simple,
        correctBehavior: "constant",
        correctDelayMinutes: 1e308,
      },
      NOW,
    );

    expect(result.dueAt).toBe(new Date(NOW + 10080 * MINUTE).toISOString());
  });

  it("defaults an incorrect answer to the next session", () => {
    const result = scheduleReview(
      undefined,
      false,
      { ...simple, wrongBehavior: "next_session" },
      NOW,
    );

    expect(result).toMatchObject({
      status: "incorrect",
      dueAt: null,
      deferredNextSession: true,
    });
  });

  it("returns an incorrect answer the next day or after a delay", () => {
    const nextDay = scheduleReview(
      undefined,
      false,
      { ...simple, wrongBehavior: "next_day" },
      NOW,
    );
    const delayed = scheduleReview(
      undefined,
      false,
      {
        ...simple,
        wrongBehavior: "constant",
        wrongDelayMinutes: 4,
      },
      NOW,
    );

    expect(nextDay.dueAt).toBe(new Date(NOW + DAY).toISOString());
    expect(delayed.dueAt).toBe(new Date(NOW + 4 * MINUTE).toISOString());
  });

  it("never returns an incorrect answer after a never behavior", () => {
    const result = scheduleReview(
      undefined,
      false,
      { ...simple, wrongBehavior: "never" },
      NOW,
    );

    expect(result).toMatchObject({ dueAt: null, deferredNextSession: false });
  });
});

describe("once and wrong-only scheduling", () => {
  it("retires a correct card in once mode", () => {
    const result = scheduleReview(
      undefined,
      true,
      settings({ reviewMode: "once" }),
      NOW,
    );

    expect(result).toMatchObject({
      status: "correct",
      dueAt: null,
      intervalDays: 0,
    });
  });

  it("retires a correct card in wrong-only mode", () => {
    const result = scheduleReview(
      undefined,
      true,
      settings({ reviewMode: "wrong_only" }),
      NOW,
    );

    expect(result.dueAt).toBeNull();
  });

  it("retries a wrong card in wrong-only mode", () => {
    const result = scheduleReview(
      undefined,
      false,
      settings({ reviewMode: "wrong_only", wrongRetryMinutes: 3 }),
      NOW,
    );

    expect(result.dueAt).toBe(new Date(NOW + 3 * MINUTE).toISOString());
  });

  it("treats an unknown mode like srs", () => {
    const result = scheduleReview(
      undefined,
      true,
      { ...settings(), reviewMode: "mystery" } as unknown as StudySettings,
      NOW,
    );

    expect(result.intervalDays).toBe(1);
  });
});
