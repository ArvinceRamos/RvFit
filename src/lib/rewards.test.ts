import { describe, expect, it } from "vitest";
import { finishSummary, isRecapTime, recapText, weekStrip, workoutWords, type FinishedWorkout } from "./rewards";
import type { EarlierLog } from "./workouts/progression";

type Row = EarlierLog["workout_log_sets"][number];
// [reps, kg] for each set of one exercise.
const sets = (exercise_key: string, ...all: [number, number | null][]): Row[] =>
  all.map(([reps, weight_kg], index) => ({ exercise_key, set_number: index + 1, reps, seconds: null, weight_kg }));
const holds = (exercise_key: string, ...all: number[]): Row[] =>
  all.map((seconds, index) => ({ exercise_key, set_number: index + 1, reps: null, seconds, weight_kg: null }));
const log = (performed_on: string, ...rows: Row[][]): FinishedWorkout => ({ performed_on, duration_min: null, workout_log_sets: rows.flat() });
const gains = (now: Row[], before: Row[], units: "metric" | "imperial" = "metric") =>
  finishSummary(log("2026-12-22", now), [log("2026-12-15", before)], units).gains.map((gain) => `${gain.name} ${gain.change}: ${gain.detail}`);

describe("weekStrip", () => {
  const today = "2026-12-23"; // Wednesday
  const next = (done: number) => ({ status: "next", dayKey: "b", dayName: "Full body B", done, planned: 3 }) as const;

  it("marks logged days and workouts from Monday to Sunday, with words for each day", () => {
    const strip = weekStrip({
      today,
      meals: [
        { meal_date: "2026-12-20", eaten: true }, // last week
        { meal_date: "2026-12-21", eaten: true },
        { meal_date: "2026-12-21", eaten: true },
        { meal_date: "2026-12-23", eaten: false }, // planned only
      ],
      workouts: [{ performed_on: "2026-12-21" }],
      nextUp: next(1),
    });
    expect(strip.days.map((day) => day.letter).join("")).toBe("MTWTFSS");
    expect(strip.days.map((day) => day.words)).toEqual([
      "Monday: food logged, workout done", "Tuesday: nothing logged", "Wednesday, today: nothing logged yet", "Thursday", "Friday", "Saturday", "Sunday",
    ]);
    expect(strip.days.map((day) => day.food)).toEqual([true, false, false, false, false, false, false]);
    expect(strip.days.filter((day) => day.isToday).map((day) => day.date)).toEqual([today]);
    expect([strip.daysText, strip.workoutsText]).toEqual(["1 day logged", "1 of 3 workouts"]);
  });

  it("never opens a week with zeros", () => {
    const strip = weekStrip({ today: "2026-12-21", meals: [], workouts: [], nextUp: next(0) });
    expect([strip.daysText, strip.workoutsText]).toEqual([null, null]);
  });

  it("shows food alone when workouts could not be read", () => {
    const strip = weekStrip({ today, meals: [{ meal_date: today, eaten: true }], workouts: null, nextUp: null });
    expect([strip.daysText, strip.workoutsText]).toEqual(["1 day logged", null]);
  });

  it("uses the plan's number only while the counts agree", () => {
    expect(workoutWords(2, next(2))).toBe("of 3 workouts");
    expect(workoutWords(2, next(1))).toBe("workouts");
    expect(workoutWords(4, { status: "done", done: 3, planned: 3 })).toBe("workouts");
    expect(workoutWords(1, null)).toBe("workout");
  });
});

describe("finishSummary", () => {
  it("a first workout says what was done, and claims no gain", () => {
    const finish = finishSummary({ ...log("2026-12-22", sets("leg-press", [10, 80], [9, 80]), holds("plank", 30)), duration_min: 45 }, [], "metric");
    expect(finish).toEqual({
      groups: [2, 1],
      setCount: 3,
      detail: "2 exercises · 45 min",
      gains: [],
      done: [{ name: "Leg press", sets: "2 sets", best: "10 × 80 kg" }, { name: "Plank", sets: "1 set", best: "30 s" }],
      first: true,
    });
  });

  it("compares with the last workout that has the exercise, not only the last workout", () => {
    const earlier = [log("2026-12-19", sets("lat-pulldown", [10, 40])), log("2026-12-17", sets("leg-press", [8, 100])), log("2026-12-10", sets("leg-press", [8, 60]))];
    const finish = finishSummary(log("2026-12-22", sets("leg-press", [8, 110])), earlier, "metric");
    expect(finish.gains).toEqual([{ name: "Leg press", change: "+10 kg", detail: "Now 8 × 110 kg, last time 8 × 100 kg" }]);
    expect(finish.first).toBe(false);
  });

  it("counts more reps, a longer hold and more reps over all sets", () => {
    expect(gains(sets("leg-press", [9, 100], [8, 100]), sets("leg-press", [8, 100], [8, 100]))).toEqual(["Leg press +1 rep: Now 9 × 100 kg, last time 8 × 100 kg"]);
    expect(gains(holds("plank", 35), holds("plank", 30))).toEqual(["Plank +5 s: Now 35 s, last time 30 s"]);
    expect(gains(sets("leg-press", [10, 40], [10, 40]), sets("leg-press", [10, 40], [8, 40]))).toEqual(["Leg press +2 reps: 20 reps over all sets, last time 18"]);
  });

  it("uses the user's units, and names the dumbbell weight once", () => {
    expect(gains(sets("leg-press", [8, 102.06]), sets("leg-press", [8, 90.72]), "imperial")).toEqual(["Leg press +25 lb: Now 8 × 225 lb, last time 8 × 200 lb"]);
    expect(gains(sets("dumbbell-bench-press", [8, 14]), sets("dumbbell-bench-press", [8, 12]))).toEqual([
      "Dumbbell bench press +2 kg: Now 8 × 14 kg per dumbbell, last time 8 × 12 kg",
    ]);
  });

  it("leaves out the same, less, an unknown weight and the machine that helps", () => {
    expect(gains(sets("leg-press", [8, 100]), sets("leg-press", [8, 100]))).toEqual([]);
    expect(gains(sets("leg-press", [12, 90], [12, 90]), sets("leg-press", [8, 100]))).toEqual([]);
    expect(gains(sets("leg-press", [8, 100], [8, 60]), sets("leg-press", [8, 100]))).toEqual([]);
    expect(gains(sets("leg-press", [8, 100]), sets("leg-press", [8, null]))).toEqual([]);
    expect(gains(sets("leg-press", [9, null]), sets("leg-press", [8, null]))).toEqual([]);
    expect(gains(sets("assisted-pull-up-machine", [8, 50]), sets("assisted-pull-up-machine", [8, 40]))).toEqual([]);
  });

  it("falls back to what was done, without a word about it, when nothing went up", () => {
    const finish = finishSummary(log("2026-12-22", sets("leg-press", [6, 90]), sets("assisted-pull-up-machine", [8, 40])), [log("2026-12-15", sets("leg-press", [8, 100]))], "metric");
    expect(finish.gains).toEqual([]);
    expect(finish.first).toBe(false);
    expect(finish.done).toEqual([{ name: "Leg press", sets: "1 set", best: "6 × 90 kg" }, { name: "Assisted pull-up machine", sets: "1 set", best: null }]);
  });

  it("does not call it a first workout when the earlier ones could not be read", () => {
    expect(finishSummary(log("2026-12-22", sets("leg-press", [8, 100])), null, "metric")).toMatchObject({ gains: [], first: false });
  });
});

describe("Monday recap", () => {
  const range = { from: "2026-12-14", to: "2026-12-20" };
  const eaten = (...dates: string[]) => dates.map((meal_date) => ({ meal_date, eaten: true }));

  it("shows on Monday until something is logged", () => {
    expect(isRecapTime("2026-12-21", false)).toBe(true);
    expect(isRecapTime("2026-12-21", true)).toBe(false);
    for (const day of ["2026-12-20", "2026-12-22"]) expect(isRecapTime(day, false)).toBe(false);
  });

  it("counts last week only and names the exercise that gained the most", () => {
    const logs = [
      log("2026-12-21", sets("leg-press", [8, 200])),
      log("2026-12-18", sets("leg-press", [8, 102.5]), sets("dumbbell-bench-press", [8, 14])),
      log("2026-12-14", sets("leg-press", [8, 101])),
      log("2026-12-11", sets("leg-press", [8, 100]), sets("dumbbell-bench-press", [8, 13])),
    ];
    const meals = [...eaten("2026-12-13", "2026-12-14", "2026-12-14", "2026-12-16", "2026-12-20", "2026-12-21"), { meal_date: "2026-12-17", eaten: false }];
    expect(recapText({ ...range, meals, logs, units: "metric" })).toBe("3 days logged, 2 workouts. Leg press up 2.5 kg.");
  });

  it("compares inside the week when the exercise is new, and says per dumbbell", () => {
    const logs = [log("2026-12-18", sets("dumbbell-bench-press", [8, 14])), log("2026-12-15", sets("dumbbell-bench-press", [8, 12]))];
    expect(recapText({ ...range, meals: [], logs, units: "metric" })).toBe("2 workouts. Dumbbell bench press up 2 kg per dumbbell.");
  });

  it("leaves out what is empty, and says nothing after an empty week", () => {
    expect(recapText({ ...range, meals: eaten("2026-12-15"), logs: [], units: "metric" })).toBe("1 day logged.");
    expect(recapText({ ...range, meals: [], logs: [log("2026-12-15", sets("leg-press", [8, 100]))], units: "metric" })).toBe("1 workout.");
    expect(recapText({ ...range, meals: eaten("2026-12-13"), logs: [log("2026-12-08", sets("leg-press", [8, 100]))], units: "metric" })).toBeNull();
  });
});
