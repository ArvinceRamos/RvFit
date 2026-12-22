import { describe, expect, it } from "vitest";
import type { WeekDay } from "./week-data";
import { weekRow } from "./week-row";

const today = "2026-12-22";
const day = (over: Partial<WeekDay>, kcal = 0): WeekDay => ({
  date: today, totals: { kcal, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, fiber_incomplete: false }, meal_count: 0, eaten_count: 0,
  planned_kcal: 0, workouts: [], suggested: { kind: "training", name: "Full body A" }, target_kcal: 2349, ...over,
});
const workout = { id: "w1", day_name: "Full body A", set_count: 9 } as WeekDay["workouts"][number];

describe("weekRow", () => {
  it("says what was eaten of the target, and what is still planned today", () => {
    expect(weekRow(day({ meal_count: 1 }, 1345), today).food).toBe("1,345 of 2,349 kcal");
    expect(weekRow(day({ meal_count: 2, planned_kcal: 567 }, 550), today).food).toBe("550 of 2,349 kcal · +567 planned");
    expect(weekRow(day({ meal_count: 1, target_kcal: null }, 1345), today).food).toBe("1,345 kcal");
    expect(weekRow(day({ date: "2026-12-23", meal_count: 1, planned_kcal: 567 }), today).food).toBe("567 kcal planned");
  });

  it("suggests a workout or a rest day from today on, until one is logged", () => {
    expect(weekRow(day({}), today)).toEqual({ food: null, suggestion: "Full body A", empty: null });
    expect(weekRow(day({ date: "2026-12-23", suggested: { kind: "rest" } }), today).suggestion).toBe("Rest day");
    expect(weekRow(day({ workouts: [workout] }), today)).toEqual({ food: null, suggestion: null, empty: null });
  });

  it("never names a missed workout on an earlier day", () => {
    expect(weekRow(day({ date: "2026-12-21" }), today)).toEqual({ food: null, suggestion: null, empty: "Nothing logged" });
  });

  it("says a later day without a plan is empty", () => {
    expect(weekRow(day({ date: "2026-12-23", suggested: null }), today).empty).toBe("Nothing planned");
  });
});
