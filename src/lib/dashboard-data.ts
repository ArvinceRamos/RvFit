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
import type { SetupFlags } from "@/lib/setup-steps";
import { weekStart } from "@/lib/week";
import { nextWorkout, restUntil, type NextUp } from "@/lib/workouts/next-up";
import { resolveTemplate } from "@/lib/workouts/templates";
import type { CheckIn } from "@/lib/check-in";
import { loadCheckInData } from "@/lib/check-in-data";
import type { createClient } from "@/lib/supabase/server";
import { failedReads, logError } from "@/lib/log";

export type DashboardResult =
  | {
      ok: true;
      target: SavedTarget | null;
      totals: MealTotals;
      // Planner meals saved for today but not ticked as eaten yet.
      planned_kcal: number;
      meals: DayMeal[];
      // The blocks below fail alone: "error" (or a null setup flag) means it could not be read.
      workout: "error" | {
        logged: LoggedWorkout[];
        // The first plan day not logged this week; null without a saved training plan.
        nextUp: NextUp | null;
        // On a suggested rest day: the weekday of the next training day. Otherwise null (see restUntil).
        restUntil: string | null;
      };
      setup: SetupFlags;
      // The target check-in; null without a saved target.
      checkIn: CheckIn | null | "error";
    }
  | { ok: false; error: string };

// Only the target and today's meals can fail the page: without them there is no "calories left".
// today is the user's calendar date and now the render's moment (see requestClock).
export async function loadDashboard(supabase: Awaited<ReturnType<typeof createClient>>, today: string, nowMs: number): Promise<DashboardResult> {
  const [target, meals, anyPreferences, anyMeal, anyWeighIn, weekWorkouts, checkInData] = await Promise.all([
    loadSavedTarget(supabase),
    loadMeals(supabase, today, today),
    // One row is enough to know whether each setup step is done.
    supabase.from("user_preferences").select("experience, equipment, training_days").limit(1),
    supabase.from("meals").select("id").limit(1),
    supabase.from("body_logs").select("id").not("weight_kg", "is", null).limit(1),
    loadWorkouts(supabase, weekStart(today), today),
    loadCheckInData(supabase, nowMs, today),
  ]);
  const failed = failedReads({
    target: target === "error",
    meals: !meals,
    preferences: anyPreferences.error,
    anyMeal: anyMeal.error,
    anyWeighIn: anyWeighIn.error,
    workouts: !weekWorkouts,
    checkIn: checkInData === "error",
  });
  if (failed.length > 0) logError(`dashboard.load:${failed.join(",")}`, anyPreferences.error, anyMeal.error, anyWeighIn.error);
  if (target === "error" || !meals) return { ok: false, error: "Today could not be loaded. Please try again." };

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

  return {
    ok: true,
    target,
    // Only meals ticked as eaten count. Every meal of the day is still listed.
    totals,
    planned_kcal: planned.kcal,
    meals,
    workout: anyPreferences.error || !weekWorkouts
      ? "error"
      : { logged: weekWorkouts.filter((workout) => workout.performed_on === today), nextUp, restUntil: restUntil(nextUp, today) },
    setup: {
      hasTarget: target !== null,
      hasTrainingPlan: anyPreferences.error ? null : hasTrainingPlan(preferences),
      hasMeal: meals.length > 0 || (anyMeal.error ? null : (anyMeal.data ?? []).length > 0),
      hasWeighIn: anyWeighIn.error ? null : (anyWeighIn.data ?? []).length > 0,
    },
    checkIn: checkInData === "error" ? "error" : checkInData?.checkIn ?? null,
  };
}
