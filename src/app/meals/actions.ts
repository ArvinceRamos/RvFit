"use server";

import { refresh } from "next/cache";
import { getServiceContext } from "@/lib/supabase/auth";
import type { DayTotalsResult } from "@/lib/meal-days-data";
import {
  copyMealDay,
  copyMealToDate,
  deleteMeal,
  loadDayTotalsFor,
  loadPlanDayMeals,
  mealSignInErrors,
  saveMeal,
  saveMealPlan,
  setMealEaten,
  type CopyMealDayResult,
  type CopyMealResult,
  type PlanDaysResult,
  type SaveMealPlanResult,
  type SaveMealResult,
} from "@/lib/meals-service";
import type { ServiceResult } from "@/lib/service-context";

// The checks, database calls and messages are in src/lib/meals-service.ts, shared with the phone app.
// These actions add the signed-in check and refresh the page after a change.
export type { CopyMealDayResult, CopyMealResult, PlanDaysResult, SaveMealPlanResult, SaveMealResult };
export type SetMealEatenResult = ServiceResult;
export type DeleteMealResult = ServiceResult;

export async function saveMealAction(rawMeal: unknown): Promise<SaveMealResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: mealSignInErrors.save };
  const result = await saveMeal(context, rawMeal);
  // An edited meal's page shows the saved meal again. A new meal's form is simply cleared.
  const editing = ((rawMeal as { mealId?: unknown } | null)?.mealId ?? null) !== null;
  if (result.ok && !result.warning && editing) refresh();
  return result;
}

export async function copyMealToDateAction(mealId: unknown, date: unknown, eaten?: unknown): Promise<CopyMealResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: mealSignInErrors.copy };
  const result = await copyMealToDate(context, mealId, date, eaten);
  // The totals and the meal list on Today and Food count the new meal.
  if (result.ok) refresh();
  return result;
}

export async function copyMealDayAction(fromDate: unknown, toDate: unknown): Promise<CopyMealDayResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: mealSignInErrors.copyDay };
  const result = await copyMealDay(context, fromDate, toDate);
  if (result.ok) refresh();
  return result;
}

export async function saveMealPlanAction(rawPlan: unknown): Promise<SaveMealPlanResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: mealSignInErrors.savePlan };
  return saveMealPlan(context, rawPlan);
}

export async function setMealEatenAction(mealId: unknown, eaten: unknown): Promise<SetMealEatenResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: mealSignInErrors.update };
  const result = await setMealEaten(context, mealId, eaten);
  // The Today and Food totals count only ticked meals.
  if (result.ok) refresh();
  return result;
}

export async function deleteMealAction(mealId: unknown): Promise<DeleteMealResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: mealSignInErrors.delete };
  const result = await deleteMeal(context, mealId);
  if (result.ok) refresh();
  return result;
}

export async function loadDayTotalsAction(date: unknown, excludeMealId: unknown): Promise<DayTotalsResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false };
  return loadDayTotalsFor(context, date, excludeMealId);
}

export async function loadPlanDaysAction(startDate: unknown, days: unknown): Promise<PlanDaysResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false };
  return loadPlanDayMeals(context, startDate, days);
}
