// Today's data, read on the server when the page renders.
import type { MealTotals } from "@/lib/meal";
import {
  eatenAndPlanned,
  loadMeals,
  loadSavedTarget,
  loadWorkouts,
  type DayMeal,
  type LoggedWorkout,
  type SavedTarget,
} from "@/lib/overview-data";
import { hasTrainingPlan } from "@/lib/preferences";
import { calculationConfig } from "@/lib/calc/config";
import { isPlanReady, type SetupFlags } from "@/lib/setup-steps";
import { usualMeals, type UsualMeal } from "@/lib/usual-meals";
import { addDays, weekStart } from "@/lib/week";
import { schemeText } from "@/lib/workouts/format";
import { nextWorkout, restUntil, type NextUp } from "@/lib/workouts/next-up";
import { orderSwaps } from "@/lib/workouts/swaps";
import { applySwaps, resolveTemplate } from "@/lib/workouts/templates";
import type { CheckIn } from "@/lib/check-in";
import { loadCheckInData } from "@/lib/check-in-data";
import type { createClient } from "@/lib/supabase/server";
import { failedReads, logError } from "@/lib/log";

export type WorkoutPreview = { exercises: { name: string; sets: string }[]; more: number };
const previewExercises = 2;

export type DashboardResult =
  | {
      ok: true;
      target: SavedTarget | null;
      totals: MealTotals;
      // Planner meals saved for today but not ticked as eaten yet.
      planned_kcal: number;
      meals: DayMeal[];
      // "Log again": meals the user often eats and has not saved for today. Empty when their allergies or avoided
      // foods could not be read, so one of those is never offered.
      usualMeals: UsualMeal[];
      // The blocks below fail alone: "error" (or a null setup flag) means it could not be read.
      workout: "error" | {
        logged: LoggedWorkout[];
        // The first plan day not logged this week; null without a saved training plan.
        nextUp: NextUp | null;
        // On a suggested rest day: the weekday of the next training day. Otherwise null (see restUntil).
        restUntil: string | null;
        // The first exercises of the next workout, with the user's swaps. Null when the swaps could not be read.
        preview: WorkoutPreview | null;
      };
      setup: SetupFlags;
      // True from the end of setup until the first meal or workout: Today shows "Your plan is ready" (see isPlanReady).
      planReady: boolean;
      // The target check-in; null without a saved target.
      checkIn: CheckIn | null | "error";
    }
  | { ok: false; error: string };

// Only the target and today's meals can fail the page: without them there is no "calories left".
// today is the user's calendar date and now the render's moment (see requestClock).
export async function loadDashboard(supabase: Awaited<ReturnType<typeof createClient>>, today: string, nowMs: number): Promise<DashboardResult> {
  const [target, recentMeals, anyPreferences, anyMeal, anyWeighIn, weekWorkouts, checkInData, avoided, swaps, anyWorkout] = await Promise.all([
    loadSavedTarget(supabase),
    // Today's meals, and the days before them for "Log again".
    loadMeals(supabase, addDays(today, -calculationConfig.usual_meals.window_days), today),
    // One row is enough to know whether each setup step is done.
    supabase.from("user_preferences").select("experience, equipment, training_days, allergy_tags").limit(1),
    supabase.from("meals").select("id").limit(1),
    supabase.from("body_logs").select("id").not("weight_kg", "is", null).limit(1),
    loadWorkouts(supabase, weekStart(today), today),
    loadCheckInData(supabase, nowMs, today),
    supabase.from("user_avoided_foods").select("food_id"),
    supabase.from("user_exercise_swaps").select("template_key, slot_key, exercise_key, updated_at"),
    supabase.from("workout_logs").select("id").limit(1),
  ]);
  const failed = failedReads({
    target: target === "error",
    meals: !recentMeals,
    preferences: anyPreferences.error,
    anyMeal: anyMeal.error,
    anyWeighIn: anyWeighIn.error,
    workouts: !weekWorkouts,
    checkIn: checkInData === "error",
    avoidedFoods: avoided.error,
    swaps: swaps.error,
    anyWorkout: anyWorkout.error,
  });
  if (failed.length > 0) logError(`dashboard.load:${failed.join(",")}`, anyPreferences.error, anyMeal.error, anyWeighIn.error, avoided.error, swaps.error, anyWorkout.error);
  if (target === "error" || !recentMeals) return { ok: false, error: "Today could not be loaded. Please try again." };

  const meals = recentMeals.filter((meal) => meal.meal_date === today);
  const { totals, planned } = eatenAndPlanned(meals);
  const preferences = anyPreferences.data?.[0];
  const template = preferences ? resolveTemplate(preferences.experience, preferences.training_days, preferences.equipment) : null;
  const nextUp = template && weekWorkouts
    ? nextWorkout(
        template.days,
        preferences!.training_days,
        weekWorkouts.filter((workout) => workout.template_key === template.key).map((workout) => workout.day_key),
      )
    : null;
  const nextDay = template && nextUp?.status === "next" && swaps.data
    ? applySwaps(template, orderSwaps(swaps.data.filter((swap) => swap.template_key === template.key))).days.find((day) => day.key === nextUp.dayKey)
    : null;

  const setup: SetupFlags = {
    hasTarget: target !== null,
    hasTrainingPlan: anyPreferences.error ? null : hasTrainingPlan(preferences),
    hasMeal: meals.length > 0 || (anyMeal.error ? null : (anyMeal.data ?? []).length > 0),
    hasWeighIn: anyWeighIn.error ? null : (anyWeighIn.data ?? []).length > 0,
  };

  return {
    ok: true,
    target,
    // Only meals ticked as eaten count. Every meal of the day is still listed.
    totals,
    planned_kcal: planned.kcal,
    meals,
    usualMeals: anyPreferences.error || avoided.error || !avoided.data
      ? []
      : usualMeals(recentMeals, today, { allergyTags: preferences?.allergy_tags ?? [], avoidedFoodIds: avoided.data.map((row) => row.food_id as string) }),
    workout: anyPreferences.error || !weekWorkouts
      ? "error"
      : {
          logged: weekWorkouts.filter((workout) => workout.performed_on === today),
          nextUp,
          restUntil: restUntil(nextUp, today),
          preview: nextDay
            ? {
                exercises: nextDay.slots.slice(0, previewExercises).map((slot) => ({ name: slot.exercise.name, sets: schemeText(slot.scheme, slot.exercise) })),
                more: Math.max(0, nextDay.slots.length - previewExercises),
              }
            : null,
        },
    setup,
    planReady: isPlanReady(setup, anyWorkout.error ? null : (anyWorkout.data ?? []).length > 0),
    checkIn: checkInData === "error" ? "error" : checkInData?.checkIn ?? null,
  };
}
