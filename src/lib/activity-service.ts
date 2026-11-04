// Steps, sleep and Other activity saves shared by the website (src/app/dashboard/actions.ts) and the
// phone app (mobile/src/services/activity.ts). Each caller checks who is signed in first.
import { validateActivityKey, validateActivityMinutes, validateSleep, validateSteps } from "@/lib/activity/inputs";
import { isCalendarDate, isUuid } from "@/lib/meal";
import { logError } from "@/lib/log";
import type { ServiceContext, ServiceResult } from "@/lib/service-context";

/** What the callers say when nobody is signed in. */
export const activitySignInErrors = {
  steps: "You must be signed in to save steps.",
  sleep: "You must be signed in to save sleep.",
  add: "You must be signed in to add an activity.",
  delete: "You must be signed in to delete an activity.",
} as const;

type DayFields = { steps: number } | { sleep_minutes: number };

// One row per user and local date. The upsert sends only the field being saved, so saving steps keeps
// the day's sleep and the other way round. There is no updated_at trigger, so it is sent here.
async function saveDay({ supabase, userId }: ServiceContext, date: string, fields: DayFields, scope: string): Promise<boolean> {
  const { error } = await supabase
    .from("daily_activity")
    .upsert({ user_id: userId, on_date: date, ...fields, updated_at: new Date().toISOString() }, { onConflict: "user_id,on_date" });
  if (error) {
    logError(scope, error);
    return false;
  }
  return true;
}

// date is the screen's local date, as for meals and workouts. Saving again replaces the day's steps.
export async function saveSteps(context: ServiceContext, date: unknown, steps: unknown): Promise<ServiceResult> {
  if (typeof date !== "string" || !isCalendarDate(date) || typeof steps !== "string") return { ok: false, error: "Steps details are invalid." };

  const validated = validateSteps(steps);
  if (!validated.ok) return validated;
  if (!(await saveDay(context, date, { steps: validated.data }, "activity.saveSteps"))) {
    return { ok: false, error: "Your steps could not be saved. Please try again." };
  }
  return { ok: true };
}

// Sleep last night is saved on today's local date, the day the user woke up. Saving again replaces it.
export async function saveSleep(context: ServiceContext, date: unknown, hours: unknown, minutes: unknown): Promise<ServiceResult> {
  if (typeof date !== "string" || !isCalendarDate(date) || typeof hours !== "string" || typeof minutes !== "string") {
    return { ok: false, error: "Sleep details are invalid." };
  }

  const validated = validateSleep(hours, minutes);
  if (!validated.ok) return validated;
  if (!(await saveDay(context, date, { sleep_minutes: validated.data }, "activity.saveSleep"))) {
    return { ok: false, error: "Your sleep could not be saved. Please try again." };
  }
  return { ok: true };
}

// Adds one Other activity entry on the screen's local date. The key is checked against the config list,
// so an unknown or walking key is refused here as well as by the form.
export async function addActivity({ supabase, userId }: ServiceContext, date: unknown, activityKey: unknown, minutes: unknown): Promise<ServiceResult> {
  if (typeof date !== "string" || !isCalendarDate(date) || typeof minutes !== "string") return { ok: false, error: "Activity details are invalid." };

  const key = validateActivityKey(activityKey);
  if (!key.ok) return key;
  const validated = validateActivityMinutes(minutes);
  if (!validated.ok) return validated;

  const { error } = await supabase
    .from("activity_logs")
    .insert({ user_id: userId, performed_on: date, activity_key: key.data, minutes: validated.data });
  if (error) {
    logError("activity.add", error);
    return { ok: false, error: "Your activity could not be saved. Please try again." };
  }
  return { ok: true };
}

// Deletes one of the caller's own entries. The user_id filter and row-level security both limit it to their rows.
export async function deleteActivity({ supabase, userId }: ServiceContext, activityId: unknown): Promise<ServiceResult> {
  if (!isUuid(activityId)) return { ok: false, error: "Activity details are invalid." };

  const { data, error } = await supabase.from("activity_logs").delete().eq("id", activityId).eq("user_id", userId).select("id");
  if (error) {
    logError("activity.delete", error);
    return { ok: false, error: "The activity could not be deleted. Please try again." };
  }
  if (!data || data.length === 0) return { ok: false, error: "Activity not found." };
  return { ok: true };
}
