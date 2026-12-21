import { describe, expect, it } from "vitest";
import { adjustReason, editTargetWords, expectedKgPerWeek, targetCheckIn, trendSlope, type CheckInInput } from "./check-in";

const day = 24 * 60 * 60 * 1000;
const now = 200 * day;

// One weigh-in a day for the last 21 days (20 days ago to today), on a straight line through startKg
// that changes by kgPerWeek. noise(i) adds a wobble to the i-th weigh-in.
function daily(startKg: number, kgPerWeek: number, noise: (i: number) => number = () => 0) {
  return Array.from({ length: 21 }, (_, i) => {
    const daysAgo = 20 - i;
    return { time: now - daysAgo * day, kg: startKg + (kgPerWeek * i) / 7 + noise(i) };
  });
}

function input(overrides: Partial<CheckInInput> = {}): CheckInInput {
  return {
    targetKcal: 2200,
    targetSetAt: now - 40 * day,
    goal: "lose",
    pace: "steady",
    floorApplied: false,
    branch: "male",
    weighIns: daily(90, -0.5),
    loggedDays: 14,
    now,
    ...overrides,
  };
}

describe("expectedKgPerWeek", () => {
  it("turns the pace into a rough weekly change", () => {
    expect(expectedKgPerWeek("lose", "steady")).toBeCloseTo(-0.4545, 3); // 500 kcal x 7 / 7700
    expect(expectedKgPerWeek("lose", "gradual")).toBeCloseTo(-0.2273, 3);
    expect(expectedKgPerWeek("gain", "gradual")).toBeCloseTo(0.0909, 3);
    expect(expectedKgPerWeek("maintain", null)).toBe(0);
  });
});

describe("trendSlope", () => {
  it("fits a straight line in kg a week with no error on a clean line", () => {
    const fit = trendSlope(daily(90, -0.5));
    expect(fit.kgPerWeek).toBeCloseTo(-0.5, 6);
    expect(fit.standardError).toBeCloseTo(0, 6);
  });

  it("reports a larger error when weigh-ins bounce around", () => {
    const fit = trendSlope(daily(90, 0, (i) => (i % 2 === 0 ? 1 : -1)));
    expect(fit.standardError).toBeGreaterThan(0.1);
  });
});

describe("targetCheckIn", () => {
  it("says nothing without a goal (for example, only manual targets so far)", () => {
    expect(targetCheckIn(input({ goal: null, pace: null }))).toEqual({ status: "no_goal" });
  });

  it("skips the first 7 days after a new target and waits for 14 days of weigh-ins after that", () => {
    const fresh = targetCheckIn(input({ targetSetAt: now - 10 * day }));
    expect(fresh).toMatchObject({ status: "not_enough_data", availableFrom: now + 11 * day });
    // Set 20 days ago: weigh-ins from days 20-14 ago are skipped, leaving 13 days of span.
    const settling = targetCheckIn(input({ targetSetAt: now - 20 * day }));
    expect(settling).toMatchObject({ status: "not_enough_data", availableFrom: now + 1 * day, spanDays: 13 });
  });

  it("needs weigh-ins on enough different days", () => {
    // 7 days with a weigh-in, spread over 18 days.
    const sparse = daily(90, -0.5).filter((_, i) => i % 3 === 0);
    expect(targetCheckIn(input({ weighIns: sparse }))).toMatchObject({ status: "not_enough_data", availableFrom: null, weighInDays: 7 });
    // Several weigh-ins on one day count once.
    const sameDay = [...sparse, { time: now - 2 * day - 1000, kg: 87 }, { time: now - 2 * day - 2000, kg: 87 }];
    expect(targetCheckIn(input({ weighIns: sameDay }))).toMatchObject({ status: "not_enough_data", weighInDays: 7 });
  });

  it("is on track when the trend is close to the pace", () => {
    // -0.5 kg a week against about -0.45 expected.
    expect(targetCheckIn(input())).toMatchObject({ status: "on_track" });
  });

  it("holds instead of suggesting when the weigh-ins are too noisy to tell", () => {
    // Flat on a loss goal, but swinging 1.5 kg either way.
    const noisy = daily(90, 0, (i) => (i % 2 === 0 ? 1.5 : -1.5)).filter((_, i) => i % 2 === 0 || i % 5 === 0);
    expect(targetCheckIn(input({ weighIns: noisy }))).toMatchObject({ status: "holding" });
  });

  it("suggests eating a little less when weight is not moving on a loss goal", () => {
    const result = targetCheckIn(input({ weighIns: daily(90, 0) }));
    expect(result).toEqual(expect.objectContaining({ status: "adjust", changeKcal: -200, suggestedKcal: 2000 }));
  });

  it("suggests eating a little more when losing much faster than planned", () => {
    const result = targetCheckIn(input({ weighIns: daily(92, -1.5) }));
    expect(result).toEqual(expect.objectContaining({ status: "adjust", changeKcal: 200, suggestedKcal: 2400 }));
  });

  it("keeps changes between 100 and 200 kcal in 50 kcal steps", () => {
    // Maintain, drifting up 0.3 kg a week: about 330 kcal a day, capped at 200.
    const drifting = targetCheckIn(input({ goal: "maintain", pace: null, weighIns: daily(80, 0.3) }));
    expect(drifting).toMatchObject({ status: "adjust", changeKcal: -200 });
    // Maintain, drifting up 0.17 kg a week: about 190 kcal, rounded to 200.
    const small = targetCheckIn(input({ goal: "maintain", pace: null, weighIns: daily(80, 0.17) }));
    expect(small).toMatchObject({ status: "adjust", changeKcal: -200 });
  });

  it("rounds the suggested target to 50 kcal", () => {
    const result = targetCheckIn(input({ targetKcal: 2099, weighIns: daily(90, 0) }));
    expect(result).toMatchObject({ status: "adjust", suggestedKcal: 1900, changeKcal: -199 });
  });

  it("never suggests going below the calorie floor", () => {
    const atFloor = targetCheckIn(input({ targetKcal: 1500, floorApplied: true, weighIns: daily(90, 0) }));
    expect(atFloor).toMatchObject({ status: "at_floor", floorKcal: 1500 });
    const nearFloor = targetCheckIn(input({ targetKcal: 1550, weighIns: daily(90, 0) }));
    expect(nearFloor).toMatchObject({ status: "adjust", changeKcal: -50, suggestedKcal: 1500 });
  });

  it("ignores weigh-ins from before the target was set and outside the window", () => {
    const old = [{ time: now - 60 * day, kg: 100 }, { time: now - 30 * day, kg: 120 }, ...daily(90, -0.5)];
    expect(targetCheckIn(input({ weighIns: old }))).toMatchObject({ status: "on_track" });
  });
});

describe("underweight guard (Lose goal)", () => {
  // 180 cm: BMI 18.5 is 59.94 kg. Losing slower than planned would normally suggest eating less.
  const slowLoss = daily(60, -0.1);

  it("never suggests eating less when the latest weigh-in gives a BMI under 18.5", () => {
    const result = targetCheckIn(input({ heightCm: 180, weighIns: slowLoss }));
    expect(result.status).toBe("underweight");
  });

  it("checks the guard even when the trend is on track", () => {
    expect(targetCheckIn(input({ heightCm: 180, weighIns: daily(60, -0.5) })).status).toBe("underweight");
  });

  it("still suggests a change above the guard or without a height", () => {
    expect(targetCheckIn(input({ heightCm: 170, weighIns: daily(90, -0.1) })).status).toBe("adjust");
    expect(targetCheckIn(input({ heightCm: null, weighIns: slowLoss })).status).toBe("adjust");
  });

  it("does not apply to Maintain or Gain", () => {
    expect(targetCheckIn(input({ goal: "gain", pace: "gradual", heightCm: 180, weighIns: daily(55, 0) })).status).not.toBe("underweight");
  });
});

describe("plateaus", () => {
  const plans = [
    { goal: "lose", pace: "gradual", sign: -1 },
    { goal: "lose", pace: "steady", sign: -1 },
    { goal: "gain", pace: "gradual", sign: 1 },
    { goal: "gain", pace: "steady", sign: 1 },
  ] as const;

  it.each(plans)("notices three flat weeks on $goal, $pace pace", ({ goal, pace, sign }) => {
    const result = targetCheckIn(input({ goal, pace, weighIns: daily(80, 0, (i) => (i % 2 ? 0.1 : -0.1)) }));
    expect(result.status).toBe("adjust");
    if (result.status !== "adjust") return;
    expect(Math.sign(result.changeKcal)).toBe(sign);
    expect(adjustReason(result)).toMatch(sign < 0 ? /not going down as planned/ : /not going up as planned/);
  });

  it("is on track while a slow gain is really moving", () => {
    expect(targetCheckIn(input({ goal: "gain", pace: "gradual", weighIns: daily(80, 0.09) })).status).toBe("on_track");
    expect(targetCheckIn(input({ goal: "gain", pace: "gradual", weighIns: daily(80, 0.2) })).status).toBe("on_track");
  });

  it("looks back up to six weeks when three are too noisy, and says how far it looked", () => {
    const swing = (i: number) => (i % 2 ? 0.3 : -0.3);
    const flat = (days: number) => Array.from({ length: days }, (_, i) => ({ time: now - i * day, kg: 80 + swing(i) }));
    const gain = { goal: "gain", pace: "gradual", targetSetAt: now - 100 * day } as const;
    expect(targetCheckIn(input({ ...gain, weighIns: flat(21) }))).toMatchObject({ status: "holding" });
    expect(targetCheckIn(input({ ...gain, weighIns: flat(43) }))).toMatchObject({ status: "adjust", windowDays: 42 });
    // A newer target shortens the look back: 7 settling days are skipped.
    expect(targetCheckIn(input({ ...gain, targetSetAt: now - 35 * day, weighIns: flat(43) }))).toMatchObject({ windowDays: 28 });
  });
});

describe("logging first", () => {
  it("asks for logged meals before suggesting less food", () => {
    const flat = daily(90, 0);
    expect(targetCheckIn(input({ weighIns: flat, loggedDays: 9 }))).toMatchObject({ status: "log_first", loggedDays: 9 });
    expect(targetCheckIn(input({ weighIns: flat, loggedDays: 10 }))).toMatchObject({ status: "adjust" });
  });

  it("never holds back advice to eat more", () => {
    expect(targetCheckIn(input({ weighIns: daily(92, -1.5), loggedDays: 0 }))).toMatchObject({ status: "adjust", changeKcal: 200 });
    expect(targetCheckIn(input({ goal: "gain", weighIns: daily(80, 0), loggedDays: 0 }))).toMatchObject({ status: "adjust", changeKcal: 200 });
  });

  it("still says so at the calorie floor", () => {
    expect(targetCheckIn(input({ targetKcal: 1500, weighIns: daily(90, 0), loggedDays: 0 }))).toMatchObject({ status: "at_floor" });
  });
});

describe("adjustReason", () => {
  it("matches the goal and the direction", () => {
    expect(adjustReason({ expectedKgPerWeek: -0.45, changeKcal: 200 })).toMatch(/faster than planned/);
    expect(adjustReason({ expectedKgPerWeek: 0.18, changeKcal: -150 })).toMatch(/faster than planned/);
    expect(adjustReason({ expectedKgPerWeek: 0, changeKcal: -200 })).toMatch(/going up/);
    expect(adjustReason({ expectedKgPerWeek: 0, changeKcal: 200 })).toMatch(/going down/);
  });
});

describe("editTargetWords", () => {
  it("points below on Change target, where the form is, and to Me elsewhere", () => {
    expect(editTargetWords("target", true)).toBe("Change your target below");
    expect(editTargetWords("goal", true)).toBe("Change your goal below");
    expect(editTargetWords("target", false)).toBe("Change your target in Me");
    expect(editTargetWords("goal", false)).toBe("Change your goal in Me");
  });
});
