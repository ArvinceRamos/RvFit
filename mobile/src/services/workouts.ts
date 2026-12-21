import * as workouts from "@/lib/workouts-service";
import { stalePlanErrors, workoutSignInErrors, type LastSessionsResult, type SaveWorkoutResult } from "@/lib/workouts-service";
import { clockNow } from "~/lib/clock";
import { currentContext, type ActionResult } from "./session";

// The app's side of src/app/workouts/actions.ts. The checks, database calls and messages are in
// src/lib/workouts-service.ts, shared with the website; this adds the signed-in check.
export type { LastSessionsResult, SaveWorkoutResult };

export async function deleteWorkoutLog(logId: unknown): Promise<ActionResult> {
  const context = await currentContext();
  return context ? workouts.deleteWorkoutLog(context, logId) : { ok: false, error: workoutSignInErrors.delete };
}

export async function saveSwap(rawSwap: unknown): Promise<ActionResult> {
  const context = await currentContext();
  return context ? workouts.saveSwap(context, rawSwap, stalePlanErrors.app) : { ok: false, error: workoutSignInErrors.swap };
}

export async function resetSwap(rawReset: unknown): Promise<ActionResult> {
  const context = await currentContext();
  return context ? workouts.resetSwap(context, rawReset) : { ok: false, error: workoutSignInErrors.swap };
}

export async function saveWorkoutLog(rawLog: unknown): Promise<SaveWorkoutResult> {
  const context = await currentContext();
  if (!context) return { ok: false, error: workoutSignInErrors.save };
  return workouts.saveWorkoutLog({ ...context, today: clockNow().today }, rawLog, stalePlanErrors.app);
}

// For each exercise, the most recent workout before the given date that contains it.
export async function fetchLastSessions(date: string, exerciseKeys: string[]): Promise<LastSessionsResult> {
  const context = await currentContext();
  return context ? workouts.loadLastSessions(context, date, exerciseKeys) : { ok: false };
}
