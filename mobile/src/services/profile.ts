import { acceptCheckIn as acceptSharedCheckIn, checkInChangedErrors, checkInSignInError, type AcceptCheckInResult } from "@/lib/check-in-service";
import * as profile from "@/lib/profile-service";
import { profileSignInErrors, type WeightChartResult } from "@/lib/profile-service";
import { clockNow } from "~/lib/clock";
import { currentContext, type ActionResult } from "./session";

// The app's side of src/app/profile/actions.ts, src/app/preferences/actions.ts and
// src/app/progress/actions.ts. The checks, database calls and messages are in src/lib/profile-service.ts
// and check-in-service.ts, shared with the website; this adds the signed-in check.
export type { AcceptCheckInResult, WeightChartResult };

// Saves edited details and a new calorie target in one transaction, recalculated from the details.
export async function saveProfileAndTarget(raw: unknown): Promise<ActionResult> {
  const context = await currentContext();
  return context ? profile.saveProfileAndTarget(context, raw) : { ok: false, error: profileSignInErrors.saveTarget };
}

// Saves the check-in suggestion as a new target row. The suggestion is worked out again from saved
// data; the screen only says which number it showed, so a stale screen cannot save a changed number.
export async function acceptCheckIn(shownKcal: number): Promise<AcceptCheckInResult> {
  const context = await currentContext();
  return context ? acceptSharedCheckIn({ ...context, today: clockNow().today }, shownKcal, checkInChangedErrors.app) : { ok: false, error: checkInSignInError };
}

export async function savePreferences(rawPreferences: unknown): Promise<ActionResult> {
  const context = await currentContext();
  return context ? profile.savePreferences(context, rawPreferences) : { ok: false, error: profileSignInErrors.savePreferences };
}

export async function fetchWeightChart(range: unknown): Promise<WeightChartResult> {
  const context = await currentContext();
  return context ? profile.loadWeightChart(context, range) : { ok: false, error: profileSignInErrors.weightChart };
}

export async function deleteWeighIn(weighInId: unknown): Promise<ActionResult> {
  const context = await currentContext();
  return context ? profile.deleteWeighIn(context, weighInId) : { ok: false, error: profileSignInErrors.deleteWeighIn };
}
