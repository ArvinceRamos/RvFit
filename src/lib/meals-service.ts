// Meal saves and reads shared by the website's server actions (src/app/meals/actions.ts) and the phone
// app's services (mobile/src/services/meals.ts). Each caller checks who is signed in first; these
// functions do the checks, the database calls and the messages, so both sides stay the same.
import { calculationConfig } from "@/lib/calc/config";
import { addTotals, isCalendarDate, isUuid, mealTotals, validateMeal, type MealTotals } from "@/lib/meal";
import { loadDayTotals, type DayTotalsResult } from "@/lib/meal-days-data";
import { checkPlanFoods, findLabelClash, labelClashMessage, validateMealPlan, type PlanFood } from "@/lib/meal-plan-save";
import type { LoggedDay } from "@/lib/meal-planner";
import { copyDayLabels, firstFreeMealLabel, itemsKey, mealsToCopy } from "@/lib/meal-slots";
import { loadMeals } from "@/lib/overview-data";
import { addDays } from "@/lib/week";
import { logError } from "@/lib/log";
import { resendWindowMs, type DbClient, type ServiceContext, type ServiceResult } from "@/lib/service-context";

/** What the callers say when nobody is signed in. */
export const mealSignInErrors = {
  save: "You must be signed in to save a meal.",
  copy: "You must be signed in to log a meal.",
  copyDay: "You must be signed in to copy meals.",
  savePlan: "You must be signed in to save a meal plan.",
  update: "You must be signed in to update a meal.",
  delete: "You must be signed in to delete a meal.",
} as const;

// warning: the meal saved but a follow-up step failed (for example the "eaten" tick).
export type SaveMealResult = { ok: true; mealId: string; warning?: string } | { ok: false; error: string };
const eatenWarning = "Meal saved, but it could not be ticked as eaten. Tick it on the Food page.";

// The first try may have been saved although its reply was lost (see resendWindowMs). Then the label is
// taken by the very same meal: its ID, or null when the label belongs to another meal.
async function findResentMeal(supabase: DbClient, meal: { meal_date: string; label: string; items: { food_id: string; grams: number }[] }): Promise<string | null> {
  const { data } = await supabase
    .from("meals")
    .select("id, created_at, meal_items(food_id, grams)")
    .eq("meal_date", meal.meal_date)
    .eq("label", meal.label)
    .maybeSingle();
  if (!data || Date.now() - new Date(data.created_at as string).getTime() > resendWindowMs) return null;
  return itemsKey(data.meal_items as { food_id: string; grams: number | string }[]) === itemsKey(meal.items) ? (data.id as string) : null;
}

export async function saveMeal({ supabase }: ServiceContext, rawMeal: unknown): Promise<SaveMealResult> {
  const validated = validateMeal(rawMeal);
  if (!validated.ok) return validated;
  const meal = validated.data;

  const { data: savedId, error } = await supabase.rpc("save_meal", {
    p_meal_id: meal.meal_id,
    p_meal_date: meal.meal_date,
    p_label: meal.label,
    p_items: meal.items,
  });
  let mealId = savedId as unknown;
  if (error?.code === "23505") {
    mealId = meal.meal_id === null ? await findResentMeal(supabase, meal) : null;
    if (mealId === null) return { ok: false, error: `${meal.label} is already used on that date. Choose another label.` };
  } else if (error) {
    logError("meals.save", error);
  }
  if (typeof mealId !== "string") {
    return { ok: false, error: "Your meal could not be saved. Please try again." };
  }

  // save_meal does not take the tick, so it is set straight after. If that fails, the meal is still saved.
  if (meal.eaten !== null) {
    const { error: eatenError } = await supabase.from("meals").update({ eaten: meal.eaten }).eq("id", mealId);
    if (eatenError) {
      logError("meals.saveEaten", eatenError);
      // The meal is saved, so report success; a retry would only hit "label already used".
      return { ok: true, mealId, warning: eatenWarning };
    }
  }
  return { ok: true, mealId };
}

export type CopyMealResult = { ok: true; label: string; warning?: string } | { ok: false; error: string };
type CopyItems = { food_id: string; grams: number | string }[];

// "Log again": copies a saved meal's foods and grams to a date as a new logged meal, under the first
// free label. Row-level security means only the owner's meal can be read. eaten: true is "Log again" on
// Today: it is ticked at once, and pressed again after a lost reply it finds the copy it already saved. Otherwise the
// copy starts unticked, like every other copy.
export async function copyMealToDate(context: ServiceContext, mealId: unknown, date: unknown, eaten?: unknown): Promise<CopyMealResult> {
  const { supabase } = context;
  if (!isUuid(mealId) || typeof date !== "string" || !isCalendarDate(date)) return { ok: false, error: "Meal details are invalid." };

  const [{ data: meal, error: mealError }, { data: sameDay, error: dayError }] = await Promise.all([
    supabase.from("meals").select("meal_items(food_id, grams)").eq("id", mealId).maybeSingle(),
    supabase.from("meals").select("label, meal_items(food_id, grams)").eq("meal_date", date),
  ]);
  if (mealError || dayError) {
    logError("meals.copy", mealError, dayError);
    return { ok: false, error: "That meal could not be copied. Please try again." };
  }
  if (!meal) return { ok: false, error: "That meal was not found." };

  const savedCopy = eaten === true && sameDay?.find((row) => itemsKey(row.meal_items as CopyItems) === itemsKey(meal.meal_items as CopyItems));
  if (savedCopy) return { ok: true, label: savedCopy.label as string };

  const label = firstFreeMealLabel((sameDay ?? []).map((row) => row.label as string));
  if (!label) return { ok: false, error: "All six meal labels are used on that day." };

  const items = (meal.meal_items as CopyItems).map((item) => ({ foodId: item.food_id, grams: Number(item.grams) }));
  const saved = await saveMeal(context, { mealId: null, date, label, items, eaten: eaten === true ? true : null });
  if (!saved.ok) return { ok: false, error: saved.error };
  return saved.warning ? { ok: true, label, warning: saved.warning } : { ok: true, label };
}

export type CopyMealDayResult = { ok: true; count: number } | { ok: false; error: string };

// "Copy yesterday": copies the meals on one date to another date with the same foods and grams,
// all or nothing. Meals already there with the same foods and grams are skipped, so a second press
// (after a reload, or in another tab) copies nothing. Each meal keeps its label when it is free on the
// new date, otherwise it takes the next free one. It saves through save_meal_plan, so the copies start
// unticked; from_plan is then cleared, because they did not come from the meal planner.
export async function copyMealDay({ supabase }: ServiceContext, fromDate: unknown, toDate: unknown): Promise<CopyMealDayResult> {
  if (typeof fromDate !== "string" || !isCalendarDate(fromDate) || typeof toDate !== "string" || !isCalendarDate(toDate) || fromDate === toDate) {
    return { ok: false, error: "Meal details are invalid." };
  }

  const [{ data: fromMeals, error: fromError }, { data: toMeals, error: toError }] = await Promise.all([
    supabase.from("meals").select("label, meal_items(food_id, grams)").eq("meal_date", fromDate).order("label").order("created_at"),
    supabase.from("meals").select("label, meal_items(food_id, grams)").eq("meal_date", toDate),
  ]);
  if (fromError || toError || !fromMeals || !toMeals) {
    logError("meals.copyDay", fromError, toError);
    return { ok: false, error: "Those meals could not be copied. Please try again." };
  }

  type CopyMeal = { label: string; meal_items: { food_id: string; grams: number | string }[] };
  const fromWithFoods = (fromMeals as CopyMeal[]).filter((meal) => meal.meal_items.length > 0);
  if (fromWithFoods.length === 0) return { ok: false, error: "There are no meals to copy." };
  const meals = mealsToCopy(fromWithFoods, toMeals as CopyMeal[]);
  if (meals.length === 0) return { ok: false, error: "Those meals are already on that day, so nothing was copied." };
  const labels = copyDayLabels(meals.map((meal) => meal.label), (toMeals as CopyMeal[]).map((row) => row.label));
  if (!labels) return { ok: false, error: "There are not enough free meal labels to copy every meal. Nothing was copied." };

  const { data: mealIds, error } = await supabase.rpc("save_meal_plan", {
    p_meals: meals.map((meal, index) => ({
      meal_date: toDate,
      label: labels[index],
      items: meal.meal_items.map((item) => ({ food_id: item.food_id, grams: Number(item.grams) })),
    })),
  });
  // A meal saved elsewhere since the read above still hits the unique label index.
  if (error?.code === "23505") return { ok: false, error: "A meal was saved on that day at the same time. Nothing was copied. Please try again." };
  if (error || !Array.isArray(mealIds) || mealIds.length !== meals.length) {
    logError("meals.copyDay", error);
    return { ok: false, error: "Those meals could not be copied. Please try again." };
  }
  // The copies are saved either way, and nothing on screen reads from_plan, so a failure is only logged.
  const { error: fromPlanError } = await supabase.from("meals").update({ from_plan: false }).in("id", mealIds as string[]);
  if (fromPlanError) logError("meals.copyDayFromPlan", fromPlanError);
  return { ok: true, count: meals.length };
}

export type SaveMealPlanResult = { ok: true; mealIds: string[] } | { ok: false; error: string };

// Saves a previewed meal plan as normal meals. Everything is checked again here, and the database
// function saves the whole plan or nothing.
export async function saveMealPlan({ supabase }: ServiceContext, rawPlan: unknown): Promise<SaveMealPlanResult> {
  const validated = validateMealPlan(rawPlan);
  if (!validated.ok) return validated;
  const meals = validated.data;

  const foodIds = [...new Set(meals.flatMap((meal) => meal.items.map((item) => item.food_id)))];
  const dates = [...new Set(meals.map((meal) => meal.meal_date))];
  const [foods, preferences, avoided, saved] = await Promise.all([
    supabase.from("foods").select("id, name, role, diet_tags, portion_class").in("id", foodIds),
    supabase.from("user_preferences").select("allergy_tags").maybeSingle(),
    supabase.from("user_avoided_foods").select("food_id"),
    supabase.from("meals").select("meal_date, label").in("meal_date", dates),
  ]);
  // If saved allergies or avoided foods cannot be read, save nothing rather than skip the check.
  if (foods.error || preferences.error || avoided.error || saved.error || !foods.data || !avoided.data || !saved.data) {
    logError("meals.savePlan", foods.error, preferences.error, avoided.error, saved.error);
    return { ok: false, error: "Your plan could not be saved. Please try again." };
  }

  const foodError = checkPlanFoods(meals, foods.data as PlanFood[], {
    allergyTags: preferences.data?.allergy_tags ?? [],
    avoidedFoodIds: avoided.data.map((row) => row.food_id),
  });
  if (foodError) return { ok: false, error: foodError };
  const clash = findLabelClash(meals, saved.data as { meal_date: string; label: string }[]);
  if (clash) return { ok: false, error: clash };

  const { data: mealIds, error } = await supabase.rpc("save_meal_plan", {
    p_meals: meals.map(({ meal_date, label, items }) => ({ meal_date, label, items })),
  });
  // A meal saved elsewhere since the check above still hits the unique label index.
  if (error?.code === "23505") return { ok: false, error: labelClashMessage };
  if (error || !Array.isArray(mealIds) || mealIds.length !== meals.length) {
    if (error) logError("meals.savePlan", error);
    return { ok: false, error: "Your plan could not be saved. Please try again." };
  }

  return { ok: true, mealIds: mealIds as string[] };
}

// Ticks a meal as eaten, or unticks it. Row-level security limits the update to the owner's meals.
export async function setMealEaten({ supabase }: ServiceContext, mealId: unknown, eaten: unknown): Promise<ServiceResult> {
  if (!isUuid(mealId) || typeof eaten !== "boolean") return { ok: false, error: "Meal details are invalid." };

  const { data, error } = await supabase.from("meals").update({ eaten }).eq("id", mealId).select("id");
  if (error) {
    logError("meals.update", error);
    return { ok: false, error: "The meal could not be updated. Please try again." };
  }
  if (!data || data.length === 0) return { ok: false, error: "Meal not found." };
  return { ok: true };
}

// Row-level security limits the delete to the owner's meals. Meal items go with the meal.
export async function deleteMeal({ supabase }: ServiceContext, mealId: unknown): Promise<ServiceResult> {
  if (!isUuid(mealId)) return { ok: false, error: "Meal details are invalid." };

  const { data, error } = await supabase.from("meals").delete().eq("id", mealId).select("id");
  if (error) {
    logError("meals.delete", error);
    return { ok: false, error: "The meal could not be deleted. Please try again." };
  }
  if (!data || data.length === 0) return { ok: false, error: "Meal not found." };
  return { ok: true };
}

// For the meal builder, whose date can change on the screen. See loadDayTotals.
export async function loadDayTotalsFor({ supabase }: ServiceContext, date: unknown, excludeMealId: unknown): Promise<DayTotalsResult> {
  if (typeof date !== "string" || !isCalendarDate(date)) return { ok: false };
  if (excludeMealId !== null && !isUuid(excludeMealId)) return { ok: false };
  return loadDayTotals(supabase, date, excludeMealId);
}

export type PlanDaysResult = { ok: true; logged: Record<string, LoggedDay> } | { ok: false };

// Labels and totals of the meals already saved on each date of a plan, for the meal planner.
export async function loadPlanDayMeals({ supabase }: ServiceContext, startDate: unknown, days: unknown): Promise<PlanDaysResult> {
  if (typeof startDate !== "string" || !isCalendarDate(startDate)) return { ok: false };
  if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > calculationConfig.meal_planner.max_days) {
    return { ok: false };
  }

  const meals = await loadMeals(supabase, startDate, addDays(startDate, days - 1));
  if (!meals) return { ok: false };
  const logged: Record<string, { labels: string[]; totals: MealTotals }> = {};
  for (const meal of meals) {
    const day = (logged[meal.meal_date] ??= { labels: [], totals: mealTotals([]) });
    day.labels.push(meal.label);
    day.totals = addTotals(day.totals, meal.totals);
  }
  return { ok: true, logged };
}
