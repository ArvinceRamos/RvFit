"use server";

import { refresh } from "next/cache";
import { acceptCheckIn, checkInChangedErrors, checkInSignInError, type AcceptCheckInResult } from "@/lib/check-in-service";
import { profileSignInErrors, saveProfileAndTarget } from "@/lib/profile-service";
import { requestClock } from "@/lib/request-clock";
import type { ServiceResult } from "@/lib/service-context";
import { getServiceContext } from "@/lib/supabase/auth";

// The checks, database calls and messages are in src/lib/profile-service.ts and check-in-service.ts,
// shared with the phone app. These actions add the signed-in check and refresh the page after a change.
export type { AcceptCheckInResult };
export type SaveProfileResult = ServiceResult;

export async function saveProfileAndTargetAction(raw: unknown): Promise<SaveProfileResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: profileSignInErrors.saveTarget };
  const result = await saveProfileAndTarget(context, raw);
  if (result.ok) refresh();
  return result;
}

export async function acceptCheckInAction(shownKcal: unknown): Promise<AcceptCheckInResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: checkInSignInError };
  const { today } = await requestClock();
  const result = await acceptCheckIn({ ...context, today }, shownKcal, checkInChangedErrors.web);
  if (result.ok) refresh();
  return result;
}
