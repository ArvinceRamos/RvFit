"use server";

import { refresh } from "next/cache";
import { getServiceContext } from "@/lib/supabase/auth";
import { requestClock } from "@/lib/request-clock";
import type { ServiceResult } from "@/lib/service-context";
import {
  deleteWorkoutLog,
  loadLastSessions,
  resetSwap,
  saveSwap,
  saveWorkoutLog,
  stalePlanErrors,
  workoutSignInErrors,
  type LastSessionsResult,
  type SaveWorkoutResult,
} from "@/lib/workouts-service";

// The checks, database calls and messages are in src/lib/workouts-service.ts, shared with the phone
// app. These actions add the signed-in check, and a swap refreshes the page.
export type { LastSessionsResult, SaveWorkoutResult };
export type SwapActionResult = ServiceResult;
export type DeleteWorkoutResult = ServiceResult;

export async function deleteWorkoutLogAction(logId: unknown): Promise<DeleteWorkoutResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: workoutSignInErrors.delete };
  // No refresh: the button is on the workout's own page, which is gone now, and it opens Train.
  return deleteWorkoutLog(context, logId);
}

export async function saveSwapAction(rawSwap: unknown): Promise<SwapActionResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: workoutSignInErrors.swap };
  const result = await saveSwap(context, rawSwap, stalePlanErrors.web);
  if (result.ok) refresh();
  return result;
}

export async function resetSwapAction(rawReset: unknown): Promise<SwapActionResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: workoutSignInErrors.swap };
  const result = await resetSwap(context, rawReset);
  if (result.ok) refresh();
  return result;
}

export async function saveWorkoutLogAction(rawLog: unknown): Promise<SaveWorkoutResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: workoutSignInErrors.save };
  const { today } = await requestClock();
  return saveWorkoutLog({ ...context, today }, rawLog, stalePlanErrors.web);
}

export async function loadLastSessionsAction(date: unknown, exerciseKeys: unknown): Promise<LastSessionsResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false };
  return loadLastSessions(context, date, exerciseKeys);
}
