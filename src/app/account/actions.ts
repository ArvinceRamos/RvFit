"use server";

import { refresh } from "next/cache";
import { profileSignInErrors, saveWeighIn } from "@/lib/profile-service";
import { saveInitialGuestDraft, type SaveGuestDraftResult } from "@/lib/save-guest-draft";
import type { ServiceResult } from "@/lib/service-context";
import { getActionUser, getServiceContext } from "@/lib/supabase/auth";

export async function saveGuestDraftAction(rawDraft: unknown): Promise<SaveGuestDraftResult> {
  const auth = await getActionUser();
  if (!auth) return { ok: false, error: "You must be signed in to save your draft." };
  const result = await saveInitialGuestDraft(auth.supabase, auth.user.id, rawDraft);
  // Only a new save changes what the Dashboard shows.
  if (result.ok && result.status === "saved") refresh();
  return result;
}

export type SaveWeighInResult = ServiceResult;

// The checks, database call and messages are in src/lib/profile-service.ts, shared with the phone app.
export async function saveWeighInAction(rawFields: unknown, preferredUnits: unknown): Promise<SaveWeighInResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: profileSignInErrors.saveWeighIn };
  const result = await saveWeighIn(context, rawFields, preferredUnits);
  if (result.ok) refresh();
  return result;
}
