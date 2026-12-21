// Workout saves and reads shared by the website's server actions (src/app/workouts/actions.ts) and the
// phone app's services (mobile/src/services/workouts.ts). Each caller checks who is signed in first.
import { isCalendarDate, isUuid } from "@/lib/meal";
import { getExercise } from "@/lib/workouts/exercises";
import { resolveUnits, validateWorkoutLog } from "@/lib/workouts/log";
import { loadLogRules, loadSavedLog, savedExercisesBySlot } from "@/lib/workouts/log-context";
import { pickLastSessions, type EarlierLog, type LastSession } from "@/lib/workouts/progression";
import { isStuck, sessionsByExercise } from "@/lib/workouts/strength";
import { orderSwaps, validateResetRequest, validateSwapRequest } from "@/lib/workouts/swaps";
import { templateKey } from "@/lib/workouts/templates";
import { logError } from "@/lib/log";
import type { DatedServiceContext, DbClient, ServiceContext, ServiceResult } from "@/lib/service-context";

/** What the callers say when nobody is signed in. */
export const workoutSignInErrors = {
  delete: "You must be signed in to delete a workout.",
  swap: "You must be signed in to change your workout.",
  save: "You must be signed in to save a workout.",
} as const;

/**
 * When the screen's plan no longer matches the saved training plan. Each side says how to get a fresh
 * screen: the website reloads the page, the app goes back and opens it again.
 */
export const stalePlanErrors = {
  web: "That plan no longer matches your training plan. Reload the page.",
  app: "That plan no longer matches your training plan. Go back and open it again.",
} as const;

// Deletes one of the caller's workout logs. Row-level security limits it to their own rows,
// and the sets are removed by the cascade.
export async function deleteWorkoutLog({ supabase }: ServiceContext, logId: unknown): Promise<ServiceResult> {
  if (!isUuid(logId)) return { ok: false, error: "Workout details are invalid." };

  const { data, error } = await supabase.from("workout_logs").delete().eq("id", logId).select("id");
  if (error) {
    logError("workouts.delete", error);
    return { ok: false, error: "The workout could not be deleted. Please try again." };
  }
  if (!data || data.length === 0) return { ok: false, error: "Workout not found." };
  return { ok: true };
}

// A swap or a new workout is only saved for the template the user's saved training plan points to.
async function currentTemplateKey(supabase: DbClient): Promise<string | null> {
  const { data: saved } = await supabase
    .from("user_preferences")
    .select("experience, equipment, training_days")
    .maybeSingle();
  return saved ? templateKey(saved.experience, saved.training_days, saved.equipment) : null;
}

export async function saveSwap({ supabase, userId }: ServiceContext, rawSwap: unknown, stalePlanError: string): Promise<ServiceResult> {
  const requestedKey = (rawSwap as { templateKey?: unknown } | null)?.templateKey;
  const { data: saved, error: loadError } = await supabase
    .from("user_exercise_swaps")
    .select("slot_key, exercise_key, updated_at")
    .eq("template_key", typeof requestedKey === "string" ? requestedKey : "");
  if (loadError) {
    logError("workouts.loadSwap", loadError);
    return { ok: false, error: "Your swap could not be saved. Please try again." };
  }

  const validated = validateSwapRequest(rawSwap, orderSwaps(saved ?? []));
  if (!validated.ok) return validated;
  const swap = validated.data;
  if (swap.templateKey !== (await currentTemplateKey(supabase))) return { ok: false, error: stalePlanError };

  const { error } = await supabase.from("user_exercise_swaps").upsert(
    {
      user_id: userId,
      template_key: swap.templateKey,
      slot_key: swap.slotKey,
      exercise_key: swap.exerciseKey,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,template_key,slot_key" },
  );
  if (error) {
    logError("workouts.saveSwap", error);
    return { ok: false, error: "Your swap could not be saved. Please try again." };
  }
  return { ok: true };
}

export async function resetSwap({ supabase, userId }: ServiceContext, rawReset: unknown): Promise<ServiceResult> {
  const validated = validateResetRequest(rawReset);
  if (!validated.ok) return validated;

  const { error } = await supabase
    .from("user_exercise_swaps")
    .delete()
    .eq("user_id", userId)
    .eq("template_key", validated.data.templateKey)
    .eq("slot_key", validated.data.slotKey);
  if (error) {
    logError("workouts.resetSwap", error);
    return { ok: false, error: "Your swap could not be reset. Please try again." };
  }
  return { ok: true };
}

export type SaveWorkoutResult = { ok: true; logId: string } | { ok: false; error: string };

const saveError = "Your workout could not be saved. Please try again.";

// today is the user's calendar date: a workout dated after tomorrow is refused.
export async function saveWorkoutLog({ supabase, today }: DatedServiceContext, rawLog: unknown, stalePlanError: string): Promise<SaveWorkoutResult> {
  const input = (rawLog ?? {}) as { logId?: unknown; templateKey?: unknown; dayKey?: unknown; saveKey?: unknown; units?: unknown };
  if (typeof input.templateKey !== "string" || typeof input.dayKey !== "string") {
    return { ok: false, error: "Workout details are invalid." };
  }
  // One key per new workout, so pressing Save again after a lost reply updates it instead of adding a second.
  const saveKey = input.saveKey ?? null;
  if (saveKey !== null && !isUuid(saveKey)) return { ok: false, error: "Workout details are invalid." };

  // A new workout uses the plan from the saved training plan. An edit keeps the workout's own plan and day.
  const logId = input.logId ?? null;
  let savedExercises = new Map<string, string>();
  if (logId === null) {
    if (input.templateKey !== (await currentTemplateKey(supabase))) return { ok: false, error: stalePlanError };
  } else {
    if (!isUuid(logId)) return { ok: false, error: "Workout details are invalid." };
    const saved = await loadSavedLog(supabase, logId);
    if (!saved) return { ok: false, error: "Workout not found." };
    if (saved.template_key !== input.templateKey || saved.day_key !== input.dayKey) {
      return { ok: false, error: "Workout details are invalid." };
    }
    savedExercises = savedExercisesBySlot(saved);
  }

  const rules = await loadLogRules(supabase, input.templateKey);
  if (!rules) return { ok: false, error: saveError };

  // The form has a kg/lb switch. Without a choice, the saved profile units are used.
  const units = resolveUnits(input.units, rules.units);
  if (!units.ok) return units;

  const validated = validateWorkoutLog(rawLog, { ...rules, units: units.data, savedExercises, today });
  if (!validated.ok) return validated;
  const log = validated.data;

  const { data: savedId, error } = await supabase.rpc("save_workout_log", {
    p_log_id: log.log_id,
    p_template_key: log.template_key,
    p_day_key: log.day_key,
    p_performed_on: log.performed_on,
    p_sets: log.sets,
    p_save_key: log.log_id === null ? saveKey : null,
    // Null when the field was blank; on an edit it replaces the saved duration, so blank clears it.
    p_duration_min: log.duration_min,
  });
  if (error || typeof savedId !== "string") {
    if (error) logError("workouts.save", error);
    return { ok: false, error: saveError };
  }
  return { ok: true, logId: savedId };
}

/** stuck: the exercises with no gain in their last few sessions (src/lib/workouts/strength.ts). */
export type LastSessionsResult = { ok: true; sessions: Record<string, LastSession>; stuck: string[] } | { ok: false };

// Placeholder bounds: at most this many exercises asked about, and this many earlier workouts looked at.
const maxExerciseKeys = 100;
const earlierWorkoutLimit = 100;

// For each exercise, the most recent workout before the given date that contains it, and whether it is stuck.
export async function loadLastSessions({ supabase }: ServiceContext, date: unknown, exerciseKeys: unknown): Promise<LastSessionsResult> {
  if (typeof date !== "string" || !isCalendarDate(date)) return { ok: false };
  if (!Array.isArray(exerciseKeys) || exerciseKeys.length > maxExerciseKeys) return { ok: false };
  const keys = [...new Set(exerciseKeys)];
  if (keys.some((key) => typeof key !== "string" || !getExercise(key))) return { ok: false };
  if (keys.length === 0) return { ok: true, sessions: {}, stuck: [] };

  // The inner join keeps only workouts that contain one of these exercises, with only those sets.
  const { data, error } = await supabase
    .from("workout_logs")
    .select("performed_on, workout_log_sets!inner(exercise_key, set_number, reps, seconds, weight_kg)")
    .in("workout_log_sets.exercise_key", keys as string[])
    .lt("performed_on", date)
    .order("performed_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(earlierWorkoutLimit);
  if (error || !data) return { ok: false };
  const logs = data as unknown as EarlierLog[];
  const stuck = [...sessionsByExercise(logs)].filter(([key, sessions]) => isStuck(sessions, getExercise(key)?.loaded ?? false, date)).map(([key]) => key);
  return { ok: true, sessions: pickLastSessions(logs, keys as string[]), stuck };
}
