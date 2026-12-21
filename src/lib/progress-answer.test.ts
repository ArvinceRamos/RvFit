import { describe, expect, it } from "vitest";
import { targetCheckIn, type CheckIn, type CheckInInput } from "./check-in";
import { progressAnswer } from "./progress-answer";

const day = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 22, 8);
const trend = { observedKgPerWeek: -0.5, expectedKgPerWeek: -0.45, windowDays: 21 };

// One weigh-in a day, oldest first, on a straight line.
const line = (startKg: number, kgPerWeek: number, days = 21) =>
  Array.from({ length: days }, (_, i) => ({ logged_at: new Date(now - (days - 1 - i) * day).toISOString(), weight_kg: startKg + (kgPerWeek * i) / 7 }));

const answer = (checkIn: CheckIn | null | "error", chart: { logged_at: string; weight_kg: number }[] | null = [], units: "metric" | "imperial" = "metric") =>
  progressAnswer({ checkIn, chart, units, now, timeZone: "UTC" });

const checkInFor = (kgPerWeek: number, change: Partial<CheckInInput> = {}) => targetCheckIn({
  targetKcal: 2200, targetSetAt: now - 40 * day, goal: "lose", pace: "steady", floorApplied: false, branch: "male", loggedDays: 14, now,
  weighIns: line(90, kgPerWeek).map((row) => ({ time: Date.parse(row.logged_at), kg: row.weight_kg })),
  ...change,
});

describe("progressAnswer with a goal", () => {
  it.each([
    [-0.5, {}, "Your weight is going down about 0.5 kg a week, close to your plan."],
    [0, {}, "Your weight is not going down as planned."],
    [-1, {}, "Your weight is going down faster than planned."],
    [0, { goal: "gain" }, "Your weight is not going up as planned."],
    [0.6, { goal: "gain" }, "Your weight is going up faster than planned."],
    [0.03, { goal: "gain", pace: "gradual" }, "Your weight is going up less than 0.1 kg a week, close to your plan."],
    [0.1, { goal: "maintain", pace: null }, "Your weight is holding steady, close to your plan."],
    [0.4, { goal: "maintain", pace: null }, "Your weight is going up."],
    [-0.4, { goal: "maintain", pace: null }, "Your weight is going down."],
    // Less food would be the answer, but the log is too thin or the target is at the minimum: the same plain fact.
    [0, { loggedDays: 3 }, "Your weight is not going down as planned."],
    [0, { floorApplied: true }, "Your weight is not going down as planned."],
  ] as const)("a trend of %s kg a week with %o", (kgPerWeek, change, text) => {
    expect(answer(checkInFor(kgPerWeek, change)).text).toBe(text);
  });

  it("uses the person's units", () => {
    expect(answer({ status: "on_track", ...trend }, [], "imperial").text).toBe("Your weight is going down about 1.1 lb a week, close to your plan.");
  });

  it("says what is needed when there are not enough weigh-ins, and when the earliest answer is", () => {
    const early = answer({ status: "not_enough_data", availableFrom: Date.UTC(2027, 0, 5), weighInDays: 0, spanDays: 0 });
    expect(early.text).toBe("It is too soon to tell if your plan is working.");
    expect(early.detail).toBe("Weigh in on at least 8 different days, spread over at least 14 days. The first 7 days after a new target do not count, so the earliest answer is Jan 5, 2027.");
    expect(answer({ status: "not_enough_data", availableFrom: null, weighInDays: 1, spanDays: 0 }).detail).toContain("So far you have 1 day with a weigh-in, over 0 days.");
  });

  it("does not judge a noisy trend or praise a loss at a low weight", () => {
    expect(answer({ status: "holding", ...trend }).text).toMatch(/^It is too soon to tell/);
    expect(answer({ status: "underweight", ...trend })).toEqual({ text: "Your weight is going down about 0.5 kg a week.", detail: "Read your check-in before you go on." });
  });
});

describe("progressAnswer without a goal", () => {
  it.each([null, { status: "no_goal" } as const])("only says what changed (%o)", (checkIn) => {
    const result = answer(checkIn, line(80, 0.4));
    expect(result).toEqual({ text: "Your weight is going up about 0.4 kg a week.", detail: "You have no goal set, so this only says what changed." });
    expect(answer(checkIn, line(80, 0)).text).toBe("Your weight shows no clear change over the last 3 weeks.");
  });

  it("does not call ups and downs a change", () => {
    const noisy = line(80, 0.1).map((row, i) => ({ ...row, weight_kg: row.weight_kg + (i % 2 ? 0.8 : -0.8) }));
    expect(answer(null, noisy).text).toBe("Your weight shows no clear change over the last 3 weeks.");
  });

  it("asks for the same weigh-ins as the check-in", () => {
    const result = answer(null, line(80, 0.4, 5));
    expect(result.text).toBe("There are not enough weigh-ins yet to show a trend.");
    expect(result.detail).toBe("Weigh in on at least 8 different days, spread over at least 14 days. So far you have 5 days with a weigh-in, over 4 days.");
    expect(answer(null, []).detail).toContain("You have none in that time yet.");
  });
});

describe("progressAnswer after a failed read", () => {
  it("says the check-in failed and never says there is no goal", () => {
    const result = answer("error", line(80, -0.4));
    expect(result.text).toBe("Your weight is going down about 0.4 kg a week.");
    expect(result.detail).toBe("Your check-in could not be loaded, so this is not compared with your plan.");
    expect(answer("error", null).text).toBe("Your weight trend could not be loaded.");
    expect(answer(null, null).text).toBe("Your weight trend could not be loaded.");
  });
});
