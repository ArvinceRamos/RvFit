import { describe, expect, it } from "vitest";
import { calculationConfig } from "@/lib/calc/config";
import { addDays } from "@/lib/week";
import type { EarlierLog } from "./progression";
import { bestSetText, isStuck, sessionsByExercise, strengthChangeText, strengthEntries, strengthSetText, stuckTip } from "./strength";

type Row = [amount: number, weightKg?: number | string | null];
const start = "2026-10-05";

function log(performed_on: string, key: string, sets: Row[], measure: "reps" | "seconds" = "reps"): EarlierLog {
  return {
    performed_on,
    workout_log_sets: sets.map(([amount, weight = null], index) => ({
      exercise_key: key,
      set_number: index + 1,
      reps: measure === "reps" ? amount : null,
      seconds: measure === "seconds" ? amount : null,
      weight_kg: weight,
    })),
  };
}

// Weekly sessions of one exercise, given oldest first and passed on newest first, as the database returns them.
function weekly(key: string, sessions: Row[][], measure: "reps" | "seconds" = "reps", gapDays = 7): EarlierLog[] {
  return sessions.map((sets, index) => log(addDays(start, index * gapDays), key, sets, measure)).reverse();
}

function stuck(logs: EarlierLog[], loaded = true, daysLater = 2): boolean {
  const [sessions] = [...sessionsByExercise(logs).values()];
  return isStuck(sessions, loaded, addDays(sessions[sessions.length - 1].performedOn, daysLater));
}

const at = (weight: number | null, ...reps: number[]): Row[] => reps.map((amount) => [amount, weight]);
const same = at(50, 10, 9, 8);

describe("best set", () => {
  const best = (sets: Row[], key = "leg-press") => sessionsByExercise([log(start, key, sets)]).get(key)![0].sets[0];

  it("is the heaviest set, even with fewer reps, then the most reps", () => {
    expect(best([[12, 50], [6, 60], [8, 60], [15, 40]])).toEqual({ amount: 8, weightKg: 60 });
  });

  it("reads weights that arrive as text", () => {
    expect(best([[8, "9.50"], [8, "10.00"]])).toEqual({ amount: 8, weightKg: 10 });
  });

  it("is the most reps without a weight, and the longest hold", () => {
    expect(best([[8], [12], [10]], "push-up")).toEqual({ amount: 12, weightKg: null });
    expect(sessionsByExercise([log(start, "plank", [[30], [45]], "seconds")]).get("plank")![0].sets[0]).toEqual({ amount: 45, weightKg: null });
  });

  it("leaves out a set without a weight when another set that day has one", () => {
    expect(sessionsByExercise([log(start, "leg-press", [[15, null], [8, 50]])]).get("leg-press")![0].sets).toEqual([{ amount: 8, weightKg: 50 }]);
  });

  it("treats kg and lb rounding of one weight as the same weight", () => {
    expect(best([[8, 20.04], [10, 20]])).toEqual({ amount: 10, weightKg: 20 });
  });

  it("makes two workouts on one date one session, the better one, in any order", () => {
    const [a, b] = [log(start, "leg-press", at(50, 10, 10)), log(start, "leg-press", at(55, 6, 6))];
    for (const logs of [[a, b], [b, a]]) {
      expect(sessionsByExercise(logs).get("leg-press")).toEqual([{ performedOn: start, sets: [{ amount: 6, weightKg: 55 }, { amount: 6, weightKg: 55 }] }]);
    }
  });
});

describe("isStuck", () => {
  it("needs three sessions with no gain after the one they are compared with", () => {
    expect(stuck(weekly("leg-press", [same, same, same]))).toBe(false);
    expect(stuck(weekly("leg-press", [same, same, same, same]))).toBe(true);
    expect(stuck(weekly("leg-press", [same, same, same, same, same]))).toBe(true);
  });

  it("goes away after a gain and needs three more sessions to come back", () => {
    const four = [same, same, same, same];
    expect(stuck(weekly("leg-press", [...four, at(50, 11, 9, 8)]))).toBe(false);
    expect(stuck(weekly("leg-press", [...four, at(50, 11, 9, 8), at(50, 11, 9, 8), at(50, 11, 9, 8)]))).toBe(false);
    expect(stuck(weekly("leg-press", [...four, at(50, 11, 9, 8), at(50, 11, 9, 8), at(50, 10, 9, 8), at(50, 11, 9, 8)]))).toBe(true);
  });

  it("counts more reps in a later set, or an extra set, as a gain", () => {
    expect(stuck(weekly("leg-press", [same, same, same, at(50, 10, 10, 8)]))).toBe(false);
    expect(stuck(weekly("leg-press", [same, same, same, at(50, 10, 9, 8, 6)]))).toBe(false);
    // A heavier back-off set.
    const pyramid: Row[] = [[8, 60], [10, 50]];
    expect(stuck(weekly("leg-press", [pyramid, pyramid, pyramid, [[8, 60], [8, 55]]]))).toBe(false);
  });

  it("never counts going up in weight at fewer reps as stuck", () => {
    expect(stuck(weekly("leg-press", [at(50, 12, 12, 12), at(55, 8, 8, 8), at(60, 6, 6, 6), at(65, 5, 5, 5), at(70, 4, 4, 4)]))).toBe(false);
    // Up in weight, then three sessions at the new weight with no gain.
    expect(stuck(weekly("leg-press", [at(50, 12, 12), at(55, 8, 8), at(55, 8, 8), at(55, 8, 7)]))).toBe(false);
    expect(stuck(weekly("leg-press", [at(50, 12, 12), at(55, 8, 8), at(55, 8, 8), at(55, 8, 7), at(55, 7, 7)]))).toBe(true);
  });

  it("counts reps slowly going down as no gain", () => {
    expect(stuck(weekly("leg-press", [at(50, 10, 10, 10), at(50, 10, 9, 9), at(50, 9, 9, 8), at(50, 9, 8, 7)]))).toBe(true);
  });

  it.each([
    ["a lighter day", at(40, 10, 9, 8)],
    ["one lighter set", [[10, 50], [9, 50], [8, 45]] as Row[]],
    ["fewer sets", at(50, 10, 9)],
    ["far fewer reps", at(50, 7, 7, 7)],
  ])("starts the count again after an easier session: %s", (_name, easier) => {
    expect(stuck(weekly("leg-press", [same, same, same, easier]))).toBe(false);
    expect(stuck(weekly("leg-press", [same, same, easier, same, same]))).toBe(false);
  });

  it("does not nag while the weight is built back up, as the tip suggests", () => {
    const sessions = [same, same, same, same, at(45, 10, 10, 10), at(47.5, 9, 9, 8), at(50, 8, 8, 8)];
    for (let length = 5; length <= sessions.length; length++) expect(stuck(weekly("leg-press", sessions.slice(0, length)))).toBe(false);
  });

  it("does not treat a long break as failure", () => {
    const limit = calculationConfig.workouts.strength.break_days;
    const four = [same, same, same, same];
    expect(stuck(weekly("leg-press", four, "reps", limit))).toBe(true);
    expect(stuck(weekly("leg-press", four, "reps", limit + 1))).toBe(false);
    // Coming back now, after a break.
    expect(stuck(weekly("leg-press", four), true, limit)).toBe(true);
    expect(stuck(weekly("leg-press", four), true, limit + 1)).toBe(false);
  });

  it("works for reps without a weight and for holds", () => {
    expect(stuck(weekly("push-up", [at(null, 9, 8), at(null, 9, 8), at(null, 9, 7), at(null, 9, 8)]), false)).toBe(true);
    expect(stuck(weekly("push-up", [at(null, 9, 8), at(null, 9, 8), at(null, 9, 7), at(null, 9, 9)]), false)).toBe(false);
    expect(stuck(weekly("plank", [[[30]], [[30]], [[28]], [[30]]], "seconds"), false)).toBe(true);
    expect(stuck(weekly("plank", [[[30]], [[30]], [[28]], [[35]]], "seconds"), false)).toBe(false);
  });

  it("says nothing when a weighted exercise was saved without its weight", () => {
    expect(stuck(weekly("leg-press", Array(4).fill(at(null, 10, 9, 8))))).toBe(false);
    expect(stuck(weekly("leg-press", [same, same, same, at(null, 10, 9, 8)]))).toBe(false);
  });

  it("does not count two workouts on one date twice", () => {
    const logs = weekly("leg-press", [same, same, same]);
    expect(stuck([logs[0], ...logs])).toBe(false);
  });

  it("is false without any session", () => {
    expect(isStuck([], true, start)).toBe(false);
  });
});

describe("stuckTip", () => {
  it("gives one tip that fits the exercise and only suggests", () => {
    expect(stuckTip({ measure: "reps", loaded: true })).toBe(
      "No gain in your last 3 sessions. That is normal. Optional: rest longer between sets, drop the weight a little and build back up, or pick another exercise.",
    );
    expect(stuckTip({ measure: "reps", loaded: false })).not.toContain("weight");
    expect(stuckTip({ measure: "seconds", loaded: false })).toContain("hold for a shorter time");
  });
});

describe("strengthEntries", () => {
  const one = (logs: EarlierLog[]) => strengthEntries(logs)[0];

  it("lists the change after two logs, and not after one", () => {
    const logs = weekly("leg-press", [at(100, 10, 10), at(110, 8, 8)]);
    expect(one(logs)).toMatchObject({
      name: "Leg press",
      first: { performedOn: "2026-10-05", set: { amount: 10, weightKg: 100 } },
      latest: { performedOn: "2026-10-12", set: { amount: 8, weightKg: 110 } },
    });
    expect(strengthChangeText(one(logs), "metric")).toBe("+10 kg");
    expect(strengthChangeText(one(logs.slice(1)), "metric")).toBe("Nothing to compare yet");
  });

  it("follows the logs: a deleted or edited log changes the list", () => {
    const logs = weekly("leg-press", [at(100, 10), at(105, 10), at(110, 10)]);
    expect(strengthChangeText(one(logs), "metric")).toBe("+10 kg");
    expect(strengthChangeText(one(logs.slice(1)), "metric")).toBe("+5 kg");
    expect(strengthChangeText(one([{ ...logs[0], performed_on: "2026-10-01" }, ...logs.slice(1)]), "metric")).toBe("−5 kg");
  });

  it("puts the most recent exercise first, and keeps every exercise", () => {
    const logs = [log("2026-10-12", "push-up", [[10]]), log("2026-10-07", "plank", [[30]], "seconds"), log("2026-10-07", "leg-press", at(100, 8))];
    expect(strengthEntries(logs).map((entry) => entry.key)).toEqual(["push-up", "leg-press", "plank"]);
    expect(strengthEntries([])).toEqual([]);
  });

  it.each([
    ["push-up", at(null, 8, 7), at(null, 11, 9), "reps", "+3 reps", "11 reps"],
    ["push-up", at(null, 8), at(null, 7), "reps", "−1 rep", "7 reps"],
    ["plank", [[30]] as Row[], [[45]] as Row[], "seconds", "+15 s", "45 s"],
    ["leg-press", at(100, 8), at(100, 8), "reps", "No change", "8 × 100 kg"],
    ["leg-press", at(100, 8), at(100, 10), "reps", "+2 reps", "10 × 100 kg"],
    ["dumbbell-bench-press", at(10, 12), at(12, 8), "reps", "+2 kg per dumbbell", "8 × 12 kg per dumbbell"],
    ["dumbbell-farmer-carry", at(10, 30), at(12, 30), "seconds", "+2 kg per dumbbell", "30 s × 12 kg per dumbbell"],
    ["leg-press", at(null, 8), at(null, 10), "reps", "+2 reps", "10 reps, no weight saved"],
  ] as const)("writes the change of %s in plain words", (key, first, latest, measure, change, latestText) => {
    const entry = one(weekly(key, [first as Row[], latest as Row[]], measure));
    expect(strengthChangeText(entry, "metric")).toBe(change);
    expect(strengthSetText(entry, entry.latest.set, "metric")).toBe(latestText);
  });

  it("shows pounds that add up, and no change from unit rounding alone", () => {
    const entry = one(weekly("leg-press", [at(61.23, 10), at(63.5, 10)]));
    expect([entry.first!.set, entry.latest.set].map((set) => strengthSetText(entry, set, "imperial"))).toEqual(["10 × 135 lb", "10 × 140 lb"]);
    expect(strengthChangeText(entry, "imperial")).toBe("+5 lb");
    expect(strengthChangeText(one(weekly("leg-press", [at(20, 10), at(19.96, 10)])), "imperial")).toBe("No change");
  });

  it("compares a weight only with a weight", () => {
    const logs = weekly("leg-press", [at(null, 12), at(100, 8), at(105, 8)]);
    expect(one(logs).first).toMatchObject({ performedOn: "2026-10-12" });
    expect(strengthChangeText(one(logs), "metric")).toBe("+5 kg");
    expect(strengthChangeText(one(logs.slice(1)), "metric")).toBe("Nothing to compare yet");
  });
});

describe("bestSetText", () => {
  const rows = (...logs: EarlierLog[]) => logs.flatMap((item) => item.workout_log_sets);
  const squat = log(start, "barbell-back-squat", [[8, "45.00"], [10, "45.00"], [12, 40]]);
  const bench = log(start, "dumbbell-bench-press", [[9, 16]]);
  const pushUp = log(start, "push-up", [[15], [12]]);
  const plank = log(start, "plank", [[40]], "seconds");

  it("is the heaviest set of the workout, then the most reps, in the user's units", () => {
    expect(bestSetText(rows(bench, squat, pushUp), "metric")).toBe("Barbell back squat, 10 × 45 kg");
    expect(bestSetText(rows(squat), "imperial")).toBe("Barbell back squat, 10 × 99.2 lb");
    expect(bestSetText(rows(bench), "metric")).toBe("Dumbbell bench press, 9 × 16 kg per dumbbell");
  });

  it("uses reps, then seconds, when no weight was saved", () => {
    expect(bestSetText(rows(plank, pushUp), "metric")).toBe("Push-up, 15 reps");
    expect(bestSetText(rows(plank), "metric")).toBe("Plank, 40 s");
    expect(bestSetText(rows(log(start, "leg-press", [[10]])), "metric")).toBe("Leg press, 10 reps, no weight saved");
  });

  it("is left out when there is nothing to show", () => {
    expect(bestSetText([], "metric")).toBeNull();
    expect(bestSetText(rows(log(start, "gone", [[10, 50]])), "metric")).toBeNull();
  });
});
