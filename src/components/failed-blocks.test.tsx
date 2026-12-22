import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadDashboard } from "@/lib/dashboard-data";
import { nextStepFailed, nextSteps } from "@/lib/next-step";
import { loadProgress } from "@/lib/progress-data";
import { testClient } from "@/lib/service-test-client";
import { isFirstVisit } from "@/lib/setup-steps";

vi.mock("@/app/progress/actions", () => ({}));
vi.mock("@/app/profile/actions", () => ({}));
vi.mock("@/app/account/actions", () => ({}));
vi.mock("@/app/dashboard/actions", () => ({}));
vi.mock("@/app/meals/actions", () => ({}));

import { DashboardView } from "./dashboard-view";
import { ProgressView } from "./progress-view";

// One failed read on Today or Progress: its block says so, and everything else still shows (audit T5).
const today = "2026-12-22";
const now = Date.UTC(2026, 11, 22, 4);
const failure = { error: { code: "XX000", message: "read failed" } };

const target = { target_kcal: 2100, protein_g: 120, carbs_g: 230, fat_g: 67, fiber_g: 28, source: "manual", goal: null, pace: null, floor_applied: false, created_at: "2026-11-01T00:00:00Z" };
const weighIn = { id: "w1", logged_at: "2026-12-21T00:00:00Z", weight_kg: 74.5, waist_cm: null, chest_cm: null, hips_cm: null };
const saved: Record<string, unknown> = {
  calorie_targets: [target],
  body_logs: [weighIn],
  meals: [],
  workout_logs: [],
  daily_activity: [{ on_date: today, steps: 8500, sleep_minutes: 450 }],
  activity_logs: [],
  user_avoided_foods: [],
  user_exercise_swaps: [],
};
// Read with maybeSingle on Progress, and with limit on Today.
const preferences = { experience: "beginner", equipment: "gym", training_days: 3 };

// Every read of a table gets the same reply: its saved rows, or a failure for the tables in failing.
function database(failing: readonly string[], preferenceRows: unknown) {
  const db = testClient();
  const rows = { ...saved, profiles: { preferred_units: "metric" }, user_preferences: preferenceRows };
  for (const [table, data] of Object.entries(rows)) {
    db.onTable(table, ...Array.from({ length: 6 }, () => (failing.includes(table) ? failure : { data })));
  }
  return db.context.supabase;
}

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => { log = vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe("Progress", () => {
  const load = (...failing: string[]) => loadProgress(database(failing, preferences), today, now);
  const html = async (...failing: string[]) => renderToStaticMarkup(<ProgressView now={now} result={await load(...failing)} timeZone="UTC" />);

  it("shows no failure when every read works", async () => {
    const page = await html();
    expect(page).not.toContain("could not be loaded");
    expect(page).not.toMatch(/<details[^>]* open=""/);
    expect(log).not.toHaveBeenCalled();
  });

  it("keeps the weight, calories and workouts when steps fail, and never shows the steps as empty", async () => {
    const page = await html("daily_activity");
    expect(page).toContain("74.5 kg");
    expect(page).toContain("Weight chart");
    expect(page).toContain("Workouts this week");
    // The closed Activity part starts open, so the failure is seen.
    expect(page.match(/<details[^>]* open=""/g)).toHaveLength(1);
    expect(page).toContain("Your steps and sleep could not be loaded.");
    expect(page).toContain("Today&#x27;s steps and sleep could not be loaded.");
    // The burned total would be too low without steps.
    expect(page).toContain("Your burned calories could not be loaded.");
    expect(page).not.toContain("Steps today");
    expect(log.mock.calls[0][0]).toContain("progress.load:daily");
  });

  it("leaves out the lists with nothing in them", async () => {
    const page = await html();
    // Nothing eaten and no workouts, but steps and sleep for today.
    expect(page).toContain("your days show here");
    expect(page).not.toContain("nothing ticked as eaten");
    expect(page).not.toContain("Workouts per week");
    expect(page.match(/7-day average/g)).toHaveLength(3);
    saved.daily_activity = [];
    saved.body_logs = [];
    try {
      const empty = await html();
      expect(empty).not.toContain("7-day average");
      expect(empty).toContain("Add your first weigh-in");
      expect(empty).toContain("Steps today");
    } finally {
      saved.daily_activity = [{ on_date: today, steps: 8500, sleep_minutes: 450 }];
      saved.body_logs = [weighIn];
    }
  });

  it("keeps the steps when the weigh-ins fail, and never says there are none", async () => {
    const page = await html("body_logs");
    expect(page).toContain("8,500");
    expect(page).toContain("Your weigh-ins could not be loaded.");
    expect(page).toContain("Your weight trend could not be loaded.");
    expect(page).not.toMatch(/No weigh-ins|first weigh-in|not enough weigh-ins/i);
  });

  it.each([
    ["calorie_targets", "Your target could not be loaded.", "You have no goal set"],
    ["meals", "Your meals could not be loaded.", "nothing ticked as eaten"],
    ["workout_logs", "Your workouts could not be loaded.", "Workouts this week"],
    ["user_preferences", "Your training days could not be loaded.", "Set training days"],
    ["activity_logs", "Today&#x27;s activity could not be loaded.", "No activity added today"],
    ["profiles", "Your units could not be loaded, so weights are in kg for now.", "Save weigh-in"],
  ])("a failed read of %s only affects its own block, and is not shown as empty", async (table, message, empty) => {
    const page = await html(table);
    expect(page).toContain(message);
    expect(page).toContain("74.5 kg");
    expect(page).not.toContain(empty);
  });

  it("fails the strength list alone, and hides it when nothing is logged", async () => {
    const page = await html("workout_logs");
    expect(page).toContain("Your strength list could not be loaded.");
    expect(page).toContain("8,500");
    expect(await html()).not.toContain("Strength");
  });

  it("lists each exercise, folds a long list, and says when only the latest workouts were read", async () => {
    const keys = ["leg-press", "push-up", "seated-leg-curl", "goblet-squat", "glute-bridge", "split-squat"];
    const logs = ["2026-12-20", "2026-12-13"].map((performed_on, index) => ({
      performed_on,
      workout_log_sets: keys.map((exercise_key) => ({ exercise_key, set_number: 1, reps: 10 - index, seconds: null, weight_kg: exercise_key === "leg-press" ? 100 - index * 10 : null })),
    }));
    const page = async (rows: unknown[]) => {
      const result = await loadProgress(database([], preferences), today, now);
      if (!result.ok) throw new Error(result.error);
      const { strengthEntries } = await import("@/lib/workouts/strength");
      return renderToStaticMarkup(<ProgressView now={now} result={{ ...result, strength: { entries: strengthEntries(rows as typeof logs), limited: rows.length > 2 } }} timeZone="UTC" />);
    };
    const short = await page(logs);
    expect(short).toContain("+10 kg");
    expect(short).toMatch(/1 more.*exercise/);
    expect(short).not.toContain("workouts are read");
    expect(await page([...logs, ...logs])).toContain("Only your latest 1,000 workouts are read.");
  });

  it("fails as one page only when nothing could be read", async () => {
    expect(await load(...Object.keys(saved), "profiles", "user_preferences")).toEqual({ ok: false, error: "Your progress could not be loaded. Please try again." });
  });
});

describe("Today", () => {
  const load = async (failing: string[], rows: unknown = [preferences]) => loadDashboard(database(failing, rows), today, now);

  it("ends setup with the plan until a meal or workout is saved, and not when that could not be read", async () => {
    const page = renderToStaticMarkup(<DashboardView result={await load([])} />);
    expect(page).toContain("Your plan is ready");
    expect(page).toContain("2,100");
    expect(page).toContain("Your first workout");
    expect(page.match(/btn-primary/g)).toHaveLength(1);
    for (const table of ["workout_logs", "user_preferences"]) {
      expect(renderToStaticMarkup(<DashboardView result={await load([table])} />)).not.toContain("Your plan is ready");
    }
  });

  it("keeps the calories when workouts fail", async () => {
    const page = renderToStaticMarkup(<DashboardView result={await load(["workout_logs"])} />);
    expect(page).toContain("of 2,100 eaten");
    expect(page).toContain("No meals saved today.");
    expect(page).toContain("Your workout could not be loaded.");
  });

  it("names the next workout with its first exercises, and leaves them out when the swaps fail", async () => {
    const page = renderToStaticMarkup(<DashboardView result={await load([])} />);
    expect(page).toContain("Full body A");
    expect(page).toMatch(/3 sets × \d+–\d+ reps/);
    expect(page).toMatch(/and \d+ more/);
    const noSwaps = renderToStaticMarkup(<DashboardView result={await load(["user_exercise_swaps"])} />);
    expect(noSwaps).toContain("Full body A");
    expect(noSwaps).not.toContain("sets ×");
    expect(noSwaps).not.toContain("could not be loaded");
  });

  it("offers a usual meal, but not when the avoided foods or allergies could not be read", async () => {
    const row = (meal_date: string) => ({
      id: meal_date, label: "Meal 1", meal_date, from_plan: false, eaten: true, created_at: meal_date,
      meal_items: [{ food_id: "f1", grams: 100, foods: { name: "Oats, dry", diet_tags: [], kcal_per_100g: 379, protein_g_per_100g: 13, carbs_g_per_100g: 68, fat_g_per_100g: 7, fiber_g_per_100g: 10 } }],
    });
    saved.meals = [row("2026-12-20"), row("2026-12-21")];
    try {
      const names = async (failing: string[]) => {
        const result = await load(failing);
        return result.ok ? result.usualMeals.map((meal) => meal.name) : null;
      };
      expect(await names([])).toEqual(["Oats"]);
      expect(await names(["user_avoided_foods"])).toEqual([]);
      expect(await names(["user_preferences"])).toEqual([]);
    } finally {
      saved.meals = [];
    }
  });

  it("never asks for a setup step because its read failed", async () => {
    const result = await load(["user_preferences", "body_logs"]);
    if (!result.ok) throw new Error(result.error);
    expect(result.workout).toBe("error");
    expect(result.setup).toMatchObject({ hasTarget: true, hasTrainingPlan: null, hasWeighIn: null });
    expect(isFirstVisit(result.setup)).toBe(false);
    expect(nextSteps(result.setup, result.checkIn)).toEqual([]);
    expect(nextStepFailed(result.setup, result.checkIn)).toBe(true);
  });

  it("still asks for a step that is really open", async () => {
    const result = await load(["workout_logs"], []);
    if (!result.ok) throw new Error(result.error);
    expect(nextSteps(result.setup, result.checkIn).map((step) => step.key)).toEqual(["hasTrainingPlan"]);
    expect(nextStepFailed(result.setup, result.checkIn)).toBe(false);
  });

  it.each(["calorie_targets", "meals"])("fails as a page when %s cannot be read", async (table) => {
    expect(await load([table])).toEqual({ ok: false, error: "Today could not be loaded. Please try again." });
  });
});
