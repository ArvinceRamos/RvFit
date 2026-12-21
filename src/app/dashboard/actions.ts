"use server";

import { refresh } from "next/cache";
import { activitySignInErrors, addActivity, deleteActivity, saveSleep, saveSteps } from "@/lib/activity-service";
import type { ServiceResult } from "@/lib/service-context";
import { getServiceContext } from "@/lib/supabase/auth";

// The checks, database calls and messages are in src/lib/activity-service.ts, shared with the phone
// app. These actions add the signed-in check and refresh the page after a change: Today shows the saved
// value and the Burned today card counts it.
export type SaveDailyActivityResult = ServiceResult;
export type ActivityLogResult = ServiceResult;

export async function saveStepsAction(date: unknown, steps: unknown): Promise<SaveDailyActivityResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: activitySignInErrors.steps };
  const result = await saveSteps(context, date, steps);
  if (result.ok) refresh();
  return result;
}

export async function saveSleepAction(date: unknown, hours: unknown, minutes: unknown): Promise<SaveDailyActivityResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: activitySignInErrors.sleep };
  const result = await saveSleep(context, date, hours, minutes);
  if (result.ok) refresh();
  return result;
}

export async function addActivityAction(date: unknown, activityKey: unknown, minutes: unknown): Promise<ActivityLogResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: activitySignInErrors.add };
  const result = await addActivity(context, date, activityKey, minutes);
  if (result.ok) refresh();
  return result;
}

export async function deleteActivityAction(activityId: unknown): Promise<ActivityLogResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: activitySignInErrors.delete };
  const result = await deleteActivity(context, activityId);
  if (result.ok) refresh();
  return result;
}
