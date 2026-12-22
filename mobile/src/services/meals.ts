import type { DayTotalsResult } from "@/lib/meal-days-data";
import * as meals from "@/lib/meals-service";
import { mealSignInErrors, type CopyMealDayResult, type CopyMealResult, type PlanDaysResult, type SaveMealPlanResult, type SaveMealResult } from "@/lib/meals-service";
import { currentContext, type ActionResult } from "./session";

// The app's side of src/app/meals/actions.ts. The checks, database calls and messages are in
// src/lib/meals-service.ts, shared with the website; this adds the signed-in check.
export type { CopyMealDayResult, CopyMealResult, PlanDaysResult, SaveMealPlanResult, SaveMealResult };

export async function saveMeal(rawMeal: unknown): Promise<SaveMealResult> {
  const context = await currentContext();
  return context ? meals.saveMeal(context, rawMeal) : { ok: false, error: mealSignInErrors.save };
}

// "Log again": copies a saved meal's foods and grams to a date under the first free label.
export async function copyMealToDate(mealId: unknown, date: unknown, eaten?: unknown): Promise<CopyMealResult> {
  const context = await currentContext();
  return context ? meals.copyMealToDate(context, mealId, date, eaten) : { ok: false, error: mealSignInErrors.copy };
}

// "Copy yesterday": all or nothing, skipping meals already on the day with the same foods and grams.
export async function copyMealDay(fromDate: unknown, toDate: unknown): Promise<CopyMealDayResult> {
  const context = await currentContext();
  return context ? meals.copyMealDay(context, fromDate, toDate) : { ok: false, error: mealSignInErrors.copyDay };
}

export async function saveMealPlan(rawPlan: unknown): Promise<SaveMealPlanResult> {
  const context = await currentContext();
  return context ? meals.saveMealPlan(context, rawPlan) : { ok: false, error: mealSignInErrors.savePlan };
}

export async function setMealEaten(mealId: unknown, eaten: unknown): Promise<ActionResult> {
  const context = await currentContext();
  return context ? meals.setMealEaten(context, mealId, eaten) : { ok: false, error: mealSignInErrors.update };
}

export async function deleteMeal(mealId: unknown): Promise<ActionResult> {
  const context = await currentContext();
  return context ? meals.deleteMeal(context, mealId) : { ok: false, error: mealSignInErrors.delete };
}

// For the meal builder, whose date can change on the screen.
export async function fetchDayTotals(date: string, excludeMealId: string | null): Promise<DayTotalsResult> {
  const context = await currentContext();
  return context ? meals.loadDayTotalsFor(context, date, excludeMealId) : { ok: false };
}

// Labels and totals of meals already saved on each date of a plan, for the meal planner.
export async function fetchPlanDays(startDate: string, days: number): Promise<PlanDaysResult> {
  const context = await currentContext();
  return context ? meals.loadPlanDayMeals(context, startDate, days) : { ok: false };
}
