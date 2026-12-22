import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadDashboard } from "./dashboard-data";
import { loadFinish } from "./finish-data";
import { testClient } from "./service-test-client";

// The reads behind the finish screen and the Monday recap: what they show, and what they leave out when a read fails.
const failure = { error: { code: "XX000", message: "read failed" } };
const sets = (reps: number, weight_kg: number) => [{ slot_key: "a-squat-1", exercise_key: "leg-press", set_number: 1, reps, seconds: null, weight_kg }];

beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe("loadFinish", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const log = { id, template_key: "full-body-abc.beginner.gym", day_key: "a", performed_on: "2026-12-22", duration_min: 45, workout_log_sets: sets(8, 110) };
  const row = (over: object) => ({ ...log, created_at: "", workout_log_sets: [{ count: 1 }], ...over });

  // The workout, the week's, then the earlier ones: a loader function is awaited before a bare query.
  function database({ earlier, week }: { earlier: object; week: object }) {
    const db = testClient();
    db.onTable("workout_logs", { data: log }, week, earlier);
    db.onTable("profiles", { data: { preferred_units: "metric" } });
    db.onTable("user_preferences", { data: { experience: "beginner", equipment: "gym", training_days: 3 } });
    return db.context.supabase;
  }

  it("compares only with workouts saved before this one, also on the same day", async () => {
    const earlier = { data: [
      { id: "later-same-day", performed_on: "2026-12-22", workout_log_sets: sets(8, 200) },
      log,
      { id: "first-same-day", performed_on: "2026-12-22", workout_log_sets: sets(8, 100) },
      { id: "older", performed_on: "2026-12-15", workout_log_sets: sets(8, 60) },
    ] };
    const result = await loadFinish(database({ earlier, week: { data: [row({}), row({ id: "2", day_key: "b" })] } }), id, "2026-12-22");
    expect(result).toMatchObject({ ok: true, finish: { dayName: "Full body A", setCount: 1, detail: "1 exercise · 45 min", gains: [{ change: "+10 kg" }], week: { count: 2, words: "of 3 workouts this week" } } });
  });

  it("speaks of that week when the workout is from an earlier one", async () => {
    const result = await loadFinish(database({ earlier: { data: [log] }, week: { data: [row({})] } }), id, "2026-12-29");
    expect(result).toMatchObject({ ok: true, finish: { first: true, week: { count: 1, words: "workout that week" } } });
  });

  it("still opens when the other reads fail, and claims nothing", async () => {
    const result = await loadFinish(database({ earlier: failure, week: failure }), id, "2026-12-22");
    expect(result).toMatchObject({ ok: true, finish: { gains: [], first: false, week: null, done: [{ name: "Leg press", best: "8 × 110 kg" }] } });
  });

  it("says so when there is no such workout", async () => {
    expect((await loadFinish(testClient().context.supabase, id, "2026-12-22")).ok).toBe(false);
    expect((await loadFinish(testClient().context.supabase, "nonsense", "2026-12-22")).ok).toBe(false);
  });
});

describe("the Monday recap on Today", () => {
  const monday = "2026-12-21";
  const target = { target_kcal: 2100, protein_g: 120, carbs_g: 230, fat_g: 67, fiber_g: 28, source: "manual", goal: null, pace: null, floor_applied: false, created_at: "2026-11-01T00:00:00Z" };
  const meal = (id: string, meal_date: string, eaten = true) => ({ id, label: "Meal 1", meal_date, from_plan: false, eaten, meal_items: [] });
  const lastWeek = [{ performed_on: "2026-12-18", workout_log_sets: sets(8, 102.5) }, { performed_on: "2026-12-11", workout_log_sets: sets(8, 100) }];

  async function recap(today: string, over: { meals?: object[]; logs?: object } = {}) {
    const db = testClient();
    db.onTable("calorie_targets", ...Array.from({ length: 4 }, () => ({ data: [target] })));
    db.onTable("meals", ...Array.from({ length: 4 }, () => ({ data: over.meals ?? [meal("m1", "2026-12-15"), meal("m2", "2026-12-16")] })));
    db.onTable("user_preferences", { data: [{ experience: "beginner", equipment: "gym", training_days: 3 }] });
    db.onTable("body_logs", ...Array.from({ length: 4 }, () => ({ data: [] })));
    db.onTable("profiles", ...Array.from({ length: 4 }, () => ({ data: { preferred_units: "imperial" } })));
    // This week's workouts, the recap's, then whether there is any: a loader function is awaited before a bare query.
    db.onTable("workout_logs", { data: [] }, ...(today === monday ? [over.logs ?? { data: lastWeek }] : []), { data: [{ id: "w1" }] });
    const result = await loadDashboard(db.context.supabase, today, Date.parse(`${today}T04:00:00Z`));
    return result.ok && result.recap;
  }

  it("shows last week on Monday, in the user's units", async () => {
    expect(await recap(monday)).toBe("2 days logged, 1 workout. Leg press up 5.5 lb.");
  });

  it("goes away with the first ticked meal, and on Tuesday", async () => {
    expect(await recap(monday, { meals: [meal("m1", "2026-12-15"), meal("m2", monday)] })).toBeNull();
    expect(await recap(monday, { meals: [meal("m1", "2026-12-15"), meal("m2", monday, false)] })).toContain("1 day logged");
    expect(await recap("2026-12-22")).toBeNull();
  });

  it("is left out when last week could not be read", async () => {
    expect(await recap(monday, { logs: failure })).toBeNull();
  });
});
