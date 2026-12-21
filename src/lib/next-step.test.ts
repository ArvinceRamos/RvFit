import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CheckIn } from "./check-in";
import { nextSteps, shownStep } from "./next-step";
import { notNow, notNowSnapshot } from "./not-now";

const done = { hasTarget: true, hasTrainingPlan: true, hasMeal: true, hasWeighIn: true };
const trend = { observedKgPerWeek: 0, expectedKgPerWeek: -0.45, windowDays: 21 };
const adjust: CheckIn = { status: "adjust", changeKcal: -200, suggestedKcal: 1900, ...trend };

describe("nextSteps", () => {
  it("is empty when setup is done and the check-in needs nothing", () => {
    const quiet: (CheckIn | null)[] = [
      null,
      { status: "no_goal" },
      { status: "not_enough_data", availableFrom: null, weighInDays: 0, spanDays: 0 },
      { status: "on_track", ...trend },
      { status: "holding", ...trend },
    ];
    for (const checkIn of quiet) expect(nextSteps(done, checkIn)).toEqual([]);
  });

  it("puts open setup steps first and leaves out the first meal, which has the main button", () => {
    const steps = nextSteps({ hasTarget: true, hasTrainingPlan: false, hasMeal: false, hasWeighIn: false }, adjust);
    expect(steps.map((step) => step.key)).toEqual(["hasTrainingPlan", "hasWeighIn", "try-1900"]);
  });

  it("asks about a plateau in plain words, with the weeks it looked at", () => {
    expect(nextSteps(done, adjust)).toEqual([
      { kind: "try", key: "try-1900", suggestedKcal: 1900, message: "Your weight has been steady for 3 weeks. Want to try 1,900 kcal?" },
    ]);
  });

  it("says steady only when the weight has hardly moved", () => {
    const message = (change: Partial<typeof trend>, changeKcal = -200) =>
      (nextSteps(done, { ...adjust, ...change, changeKcal } as CheckIn)[0] as { message: string }).message;
    expect(message({ observedKgPerWeek: 0.4 })).toMatch(/^Your weight is not going down as planned\..* Want to try 1,900 kcal\?$/);
    expect(message({ observedKgPerWeek: -0.9 }, 200)).toMatch(/^Your weight is going down faster than planned\./);
    expect(message({ observedKgPerWeek: 0.3, expectedKgPerWeek: 0 })).toMatch(/^Your weight is going up\./);
  });

  it("never offers a change for log first, underweight or the minimum", () => {
    const notices: CheckIn[] = [
      { status: "log_first", loggedDays: 4, ...trend },
      { status: "underweight", ...trend },
      { status: "at_floor", floorKcal: 1500, ...trend },
    ];
    for (const checkIn of notices) expect(nextSteps(done, checkIn)).toMatchObject([{ kind: "notice", key: checkIn.status }]);
  });
});

describe("not now", () => {
  const stored = new Map<string, string>();
  beforeEach(() => {
    stored.clear();
    vi.useFakeTimers();
    vi.stubGlobal("localStorage", { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const shown = () => shownStep(nextSteps({ ...done, hasWeighIn: false }, adjust), notNowSnapshot().split(" "))?.key;

  it("moves on to the following step, and brings a step back after a week", () => {
    vi.setSystemTime(new Date("2026-12-22T08:00:00Z"));
    expect(shown()).toBe("hasWeighIn");
    notNow("hasWeighIn");
    expect(shown()).toBe("try-1900");
    vi.setSystemTime(new Date("2026-12-24T08:00:00Z"));
    notNow("try-1900");
    expect(shown()).toBeUndefined();
    vi.setSystemTime(new Date("2026-12-29T08:00:01Z"));
    expect(shown()).toBe("hasWeighIn");
  });

  it("shows nothing until storage is read, and ignores broken storage", () => {
    expect(shownStep(nextSteps(done, adjust), null)).toBeNull();
    stored.set("rvfit-not-now", "{broken");
    expect(shown()).toBe("hasWeighIn");
  });
});
