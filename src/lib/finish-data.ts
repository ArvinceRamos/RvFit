// The finish screen's data (RD-7), read on the server by the website and by the phone app itself.
import { failedReads, logError } from "@/lib/log";
import { isUuid } from "@/lib/meal";
import { loadUnits, loadWorkouts } from "@/lib/overview-data";
import { finishSummary, workoutWords, type Finish } from "@/lib/rewards";
import type { DbClient } from "@/lib/service-context";
import { addDays, weekStart } from "@/lib/week";
import { loadSavedLog } from "@/lib/workouts/log-context";
import { nextWorkout } from "@/lib/workouts/next-up";
import type { EarlierLog } from "@/lib/workouts/progression";
import { resolveTemplate, resolveTemplateByKey } from "@/lib/workouts/templates";

// Placeholder bound, the same as "Last time" in the workout log.
const earlierWorkoutLimit = 100;

export type FinishResult =
  | {
      ok: true;
      finish: Finish & {
        dayName: string;
        performedOn: string;
        /** Workouts in the week of this one: 2, "of 3 workouts this week". Null when it could not be read. */
        week: { count: number; words: string } | null;
      };
    }
  | { ok: false; error: string };

// Only the workout itself can fail the screen. Without the earlier ones it says what was done, and claims nothing more.
export async function loadFinish(supabase: DbClient, logId: string, today: string): Promise<FinishResult> {
  const log = isUuid(logId) ? await loadSavedLog(supabase, logId) : null;
  if (!log) return { ok: false, error: "This workout could not be loaded. It may have been deleted." };

  const monday = weekStart(log.performed_on);
  const thisWeek = monday === weekStart(today);
  const [units, earlier, week, preferences] = await Promise.all([
    loadUnits(supabase),
    supabase
      .from("workout_logs")
      .select("id, performed_on, workout_log_sets!inner(exercise_key, set_number, reps, seconds, weight_kg)")
      .in("workout_log_sets.exercise_key", [...new Set(log.workout_log_sets.map((set) => set.exercise_key))])
      .lte("performed_on", log.performed_on)
      .order("performed_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(earlierWorkoutLimit),
    loadWorkouts(supabase, monday, addDays(monday, 6)),
    supabase.from("user_preferences").select("experience, equipment, training_days").maybeSingle(),
  ]);
  const failed = failedReads({ units: !units, earlier: earlier.error, week: !week, preferences: preferences.error });
  if (failed.length > 0) logError(`finish.load:${failed.join(",")}`, earlier.error, preferences.error);

  const workoutDay = resolveTemplateByKey(log.template_key)?.days.find((day) => day.key === log.day_key);
  const slots = workoutDay?.slots.map((slot) => slot.key) ?? [];
  const sets = [...log.workout_log_sets].sort((a, b) => slots.indexOf(a.slot_key) - slots.indexOf(b.slot_key) || a.set_number - b.set_number);
  // Everything after this workout in a list that runs from newest to oldest. Another workout on the same day counts as earlier when it was saved first.
  const rows = earlier.data as unknown as (EarlierLog & { id: string })[] | null;
  const place = rows?.findIndex((row) => row.id === log.id) ?? -1;

  // The plan's count is about this week. An earlier week may have had another plan.
  const plan = thisWeek && preferences.data;
  const template = plan ? resolveTemplate(plan.experience, plan.training_days, plan.equipment) : null;
  const nextUp = plan && template && week
    ? nextWorkout(template.days, plan.training_days, week.filter((item) => item.template_key === template.key).map((item) => item.day_key))
    : null;

  return {
    ok: true,
    finish: {
      ...finishSummary({ ...log, workout_log_sets: sets }, rows && place >= 0 ? rows.slice(place + 1) : null, units ?? "metric"),
      dayName: workoutDay?.name ?? log.day_key,
      performedOn: log.performed_on,
      week: week && week.length > 0 ? { count: week.length, words: `${workoutWords(week.length, nextUp)} ${thisWeek ? "this week" : "that week"}` } : null,
    },
  };
}
