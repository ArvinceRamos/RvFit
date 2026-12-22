import { addTotals, mealTotals, type MealTotals } from "@/lib/meal";
import { nutritionColumns, nutritionFromRow, type NutritionRow } from "@/lib/meal-foods";
import type { DailyTargets } from "@/lib/suggestions";
import type { createClient } from "@/lib/supabase/server";
import type { PreferredUnits } from "@/lib/weigh-in";
import type { EarlierLog } from "@/lib/workouts/progression";
import { resolveTemplate, resolveTemplateByKey } from "@/lib/workouts/templates";

// Loaders for the Dashboard, Weekly plan, and Progress. They read as the signed-in user,
// so row-level security limits every query to that user's rows.
type Client = Awaited<ReturnType<typeof createClient>>;

type ItemRow = { grams: number | string; foods: NutritionRow };
type MealItemRow = ItemRow & { food_id: string; foods: { name: string; diet_tags: string[]; owner_id: string | null } };

// Each item belongs to one food, so PostgREST returns a single object here.
export function itemRowsTotals(items: readonly ItemRow[]): MealTotals {
  return mealTotals(items.map((item) => ({ food: nutritionFromRow(item.foods), grams: Number(item.grams) })));
}

// Day totals from several meals.
export function sumMealTotals(totals: readonly MealTotals[]): MealTotals {
  return totals.reduce(addTotals, mealTotals([]));
}

// from_plan: saved by the meal planner. eaten: counts toward the day's totals (every new meal starts unticked).
export type DayMeal = { id: string; label: string; meal_date: string; from_plan: boolean; eaten: boolean; totals: MealTotals; items: DayMealItem[] };
// own: the user's own food, which has no allergy tags.
export type DayMealItem = { food_id: string; name: string; grams: number; diet_tags: string[]; own?: boolean };

// Day totals count only meals ticked as eaten. Planned meals not yet eaten are kept apart.
export function eatenAndPlanned(meals: readonly Pick<DayMeal, "eaten" | "totals">[]): {
  totals: MealTotals;
  planned: MealTotals;
  eaten_count: number;
  meal_count: number;
} {
  const eaten = meals.filter((meal) => meal.eaten);
  return {
    totals: sumMealTotals(eaten.map((meal) => meal.totals)),
    planned: sumMealTotals(meals.filter((meal) => !meal.eaten).map((meal) => meal.totals)),
    eaten_count: eaten.length,
    meal_count: meals.length,
  };
}

export async function loadMeals(supabase: Client, from: string, to: string): Promise<DayMeal[] | null> {
  const { data, error } = await supabase
    .from("meals")
    .select(`id, label, meal_date, from_plan, eaten, created_at, meal_items(food_id, grams, foods(name, diet_tags, owner_id, ${nutritionColumns}))`)
    .gte("meal_date", from)
    .lte("meal_date", to)
    .order("meal_date")
    // Meals saved together by the planner share a created_at, so the label keeps Meal 1 to Meal 6 in order.
    .order("label")
    .order("created_at");
  if (error || !data) return null;
  return data.map((meal) => {
    const items = meal.meal_items as unknown as MealItemRow[];
    return {
      id: meal.id as string,
      label: meal.label as string,
      meal_date: meal.meal_date as string,
      from_plan: meal.from_plan as boolean,
      eaten: meal.eaten as boolean,
      totals: itemRowsTotals(items),
      items: items.map((item) => ({ food_id: item.food_id, name: item.foods.name, grams: Number(item.grams), diet_tags: item.foods.diet_tags, ...(item.foods.owner_id ? { own: true } : {}) })),
    };
  });
}

export type LoggedWorkout = {
  id: string;
  template_key: string;
  day_key: string;
  day_name: string;
  performed_on: string;
  set_count: number;
  // Null when no duration was given; the burned estimate then uses the set count.
  duration_min: number | null;
};

// A saved key that no longer matches any template shows its raw day key instead of failing.
export async function loadWorkouts(supabase: Client, from: string, to: string): Promise<LoggedWorkout[] | null> {
  const { data, error } = await supabase
    .from("workout_logs")
    .select("id, template_key, day_key, performed_on, duration_min, created_at, workout_log_sets(count)")
    .gte("performed_on", from)
    .lte("performed_on", to)
    .order("performed_on")
    .order("created_at");
  if (error || !data) return null;
  return data.map((log) => ({
    id: log.id as string,
    template_key: log.template_key as string,
    day_key: log.day_key as string,
    day_name: resolveTemplateByKey(log.template_key)?.days.find((day) => day.key === log.day_key)?.name ?? (log.day_key as string),
    performed_on: log.performed_on as string,
    // PostgREST returns the set count as a one-item list.
    set_count: (log.workout_log_sets as unknown as { count: number }[])[0]?.count ?? 0,
    duration_min: log.duration_min === null || log.duration_min === undefined ? null : Number(log.duration_min),
  }));
}

// Every logged set by workout, newest first, for the strength list. One row per workout with its sets inside, so the
// row limit counts workouts and never cuts a workout's sets. The list says so when the limit is reached.
export async function loadStrengthLogs(supabase: Client, limit: number): Promise<EarlierLog[] | null> {
  const { data, error } = await supabase
    .from("workout_logs")
    .select("performed_on, workout_log_sets(exercise_key, set_number, reps, seconds, weight_kg)")
    .order("performed_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  return error || !data ? null : (data as unknown as EarlierLog[]);
}

// goal and pace are null for a manual target.
export type SavedTarget = DailyTargets & {
  source: "calculated" | "manual";
  created_at: string;
  goal: "lose" | "maintain" | "gain" | null;
  pace: "gradual" | "steady" | null;
};

// The newest target row by created_at. Null when there is none. "error" when it could not be read.
export async function loadSavedTarget(supabase: Client): Promise<SavedTarget | null | "error"> {
  const { data, error } = await supabase
    .from("calorie_targets")
    .select("target_kcal, protein_g, carbs_g, fat_g, fiber_g, source, goal, pace, created_at")
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) return "error";
  const row = data?.[0];
  if (!row) return null;
  return {
    kcal: Number(row.target_kcal),
    protein_g: Number(row.protein_g),
    carbs_g: Number(row.carbs_g),
    fat_g: Number(row.fat_g),
    fiber_g: Number(row.fiber_g),
    source: row.source as "calculated" | "manual",
    created_at: row.created_at as string,
    goal: (row.goal as SavedTarget["goal"]) ?? null,
    pace: (row.pace as SavedTarget["pace"]) ?? null,
  };
}

export async function loadUnits(supabase: Client): Promise<PreferredUnits | null> {
  const { data, error } = await supabase.from("profiles").select("preferred_units").maybeSingle();
  if (error) return null;
  return data?.preferred_units === "imperial" ? "imperial" : "metric";
}

export type WeighInRow = {
  id: string;
  logged_at: string;
  weight_kg: number | null;
  waist_cm: number | null;
  chest_cm: number | null;
  hips_cm: number | null;
};

const bodyColumns = "id, logged_at, weight_kg, waist_cm, chest_cm, hips_cm";

function toNumber(value: number | string | null): number | null {
  return value === null ? null : Number(value);
}

function toWeighIn(row: Record<string, unknown>): WeighInRow {
  return {
    id: row.id as string,
    logged_at: row.logged_at as string,
    weight_kg: toNumber(row.weight_kg as number | string | null),
    waist_cm: toNumber(row.waist_cm as number | string | null),
    chest_cm: toNumber(row.chest_cm as number | string | null),
    hips_cm: toNumber(row.hips_cm as number | string | null),
  };
}

// Weigh-ins that have a weight since a moment. The caller applies the trend rule.
export async function loadWeighInsSince(supabase: Client, since: Date): Promise<WeighInRow[] | null> {
  const { data, error } = await supabase
    .from("body_logs")
    .select(bodyColumns)
    .not("weight_kg", "is", null)
    .gte("logged_at", since.toISOString())
    .order("logged_at", { ascending: false });
  return error || !data ? null : data.map(toWeighIn);
}

export async function loadLatestWeighIns(supabase: Client, limit: number): Promise<WeighInRow[] | null> {
  const { data, error } = await supabase.from("body_logs").select(bodyColumns).order("logged_at", { ascending: false }).limit(limit);
  return error || !data ? null : data.map(toWeighIn);
}

// Weigh-ins with a weight, newest first, for the weight chart. A null since loads every one, up to the limit.
export async function loadChartWeighIns(supabase: Client, since: Date | null, limit: number): Promise<{ logged_at: string; weight_kg: number }[] | null> {
  let query = supabase.from("body_logs").select("logged_at, weight_kg").not("weight_kg", "is", null);
  if (since) query = query.gte("logged_at", since.toISOString());
  const { data, error } = await query.order("logged_at", { ascending: false }).limit(limit);
  return error || !data ? null : data.map((row) => ({ logged_at: row.logged_at as string, weight_kg: Number(row.weight_kg) }));
}

export type PlanDay = { key: string; name: string };

// The user's workout days from the saved training plan. Never guessed: null when it is not set.
export async function loadPlanDays(supabase: Client): Promise<{ template_key: string; days: PlanDay[] } | null | "error"> {
  const { data, error } = await supabase.from("user_preferences").select("experience, equipment, training_days").maybeSingle();
  if (error) return "error";
  const template = data ? resolveTemplate(data.experience, data.training_days, data.equipment) : null;
  return template ? { template_key: template.key, days: template.days.map((day) => ({ key: day.key, name: day.name })) } : null;
}
