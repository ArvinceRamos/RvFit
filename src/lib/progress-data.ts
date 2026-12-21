// Progress page data, read on the server when the page renders.
import { activityProgress, activityWindowStart, type ActivityProgress } from "@/lib/activity/progress";
import { todayBurnInput, type ActivityEntry, type TodayBurnBase } from "@/lib/activity/today";
import { calculationConfig } from "@/lib/calc/config";
import type { CheckIn } from "@/lib/check-in";
import { loadCheckInData } from "@/lib/check-in-data";
import { logError } from "@/lib/log";
import {
  loadChartWeighIns,
  loadLatestWeighIns,
  loadMeals,
  loadSavedTarget,
  loadUnits,
  loadWeighInsSince,
  loadWorkouts,
  type SavedTarget,
  type WeighInRow,
} from "@/lib/overview-data";
import { sevenDayKcal, sevenDayStart, weightTrend, workoutsPerWeek, type KcalDay, type WeekCount, type WeightTrend } from "@/lib/progress";
import type { createClient } from "@/lib/supabase/server";
import type { PreferredUnits } from "@/lib/weigh-in";
import { addDays, recentWeekStarts } from "@/lib/week";
import { DEFAULT_CHART_RANGE, rangeStart } from "@/lib/weight-chart";

export type ChartPoint = { logged_at: string; weight_kg: number };

export type ProgressResult =
  | {
      ok: true;
      units: PreferredUnits;
      trend: WeightTrend;
      history: WeighInRow[];
      weeks: WeekCount[];
      plannedDays: number | null;
      // The current goal and pace, shown as context next to the trend. Null for a manual target.
      goal: SavedTarget["goal"];
      pace: SavedTarget["pace"];
      // The target check-in; null without a saved target.
      checkIn: CheckIn | null;
      // The chart's first range (DEFAULT_CHART_RANGE), newest first, in kg. Other ranges load when picked.
      chart: ChartPoint[] | null;
      // Eaten calories for the last 7 days, and the target to compare with (null without one).
      kcalDays: KcalDay[];
      targetKcal: number | null;
      // Steps and Sleep averages and the last 7 dates (for information only).
      activity: ActivityProgress;
      // Today's steps and sleep (null when not saved), and the Burned today card's input.
      // Burned calories are for information only: nothing else uses them.
      // entries: today's Other activity rows, oldest first, for the list with Delete.
      todayActivity: { steps: number | null; sleep_minutes: number | null; burn: TodayBurnBase; entries: ActivityEntry[] };
    }
  | { ok: false; error: string };

// Weigh-in history, the weight trend, and workouts per week. Values stay in kg and cm.
// Pages convert them to the user's units. today is the user's calendar date and now the render's moment.
export async function loadProgress(supabase: Awaited<ReturnType<typeof createClient>>, today: string, nowMs: number): Promise<ProgressResult> {
  const { trend_window_days, history_weigh_ins, workout_weeks } = calculationConfig.progress;
  const now = new Date(nowMs);
  const since = new Date(now.getTime() - trend_window_days * 24 * 60 * 60 * 1000);
  const oldestWeek = recentWeekStarts(today, workout_weeks)[workout_weeks - 1];
  const [units, history, recent, workouts, preferences, target, checkInData, chart, meals, daily, details, latestWeight, activities] = await Promise.all([
    loadUnits(supabase),
    loadLatestWeighIns(supabase, history_weigh_ins),
    loadWeighInsSince(supabase, since),
    loadWorkouts(supabase, oldestWeek, addDays(today, 7)),
    // Training days from the training plan, for the workouts ring. Null means no plan yet.
    supabase.from("user_preferences").select("training_days").maybeSingle(),
    loadSavedTarget(supabase),
    loadCheckInData(supabase, now.getTime(), today),
    loadChartWeighIns(supabase, rangeStart(DEFAULT_CHART_RANGE, nowMs), calculationConfig.progress.chart_max_weigh_ins),
    loadMeals(supabase, sevenDayStart(today), today),
    supabase.from("daily_activity").select("on_date, steps, sleep_minutes").gte("on_date", activityWindowStart(today)).lte("on_date", today),
    // For the Burned today card: the resting burn needs height, age and sex, and every estimate the latest weight.
    supabase.from("profiles").select("age_years, height_cm, sex_formula_branch").maybeSingle(),
    loadChartWeighIns(supabase, null, 1),
    supabase.from("activity_logs").select("id, activity_key, minutes").eq("performed_on", today).order("created_at"),
  ]);
  if (checkInData === "error" || !units || !history || !recent || !workouts || preferences.error || target === "error" || !meals || daily.error || details.error || !latestWeight || activities.error) {
    logError("progress.load", preferences.error, daily.error, details.error, activities.error);
    return { ok: false, error: "Your progress could not be loaded. Please try again." };
  }

  const dailyToday = daily.data?.find((row) => row.on_date === today) ?? null;
  return {
    ok: true,
    units,
    trend: weightTrend(recent, now),
    history,
    weeks: workoutsPerWeek(workouts.map((workout) => workout.performed_on), today),
    plannedDays: preferences.data?.training_days ?? null,
    goal: target?.goal ?? null,
    pace: target?.pace ?? null,
    checkIn: checkInData?.checkIn ?? null,
    // A chart read error only affects the chart, which says so.
    chart,
    kcalDays: sevenDayKcal(meals.map((meal) => ({ meal_date: meal.meal_date, eaten: meal.eaten, kcal: meal.totals.kcal })), today),
    targetKcal: target?.kcal ?? null,
    activity: activityProgress(daily.data ?? [], today),
    todayActivity: {
      steps: dailyToday?.steps ?? null,
      sleep_minutes: dailyToday?.sleep_minutes ?? null,
      burn: todayBurnInput({
        profile: details.data,
        weightKg: latestWeight[0]?.weight_kg ?? null,
        workouts: workouts.filter((workout) => workout.performed_on === today),
        daily: dailyToday,
        activities: activities.data ?? [],
      }),
      entries: (activities.data ?? []).map((row) => ({ id: row.id as string, activity_key: row.activity_key as string, minutes: Number(row.minutes) })),
    },
  };
}
