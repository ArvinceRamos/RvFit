"use server";

import { refresh } from "next/cache";
import { profileSignInErrors, savePreferences } from "@/lib/profile-service";
import type { ServiceResult } from "@/lib/service-context";
import { getServiceContext } from "@/lib/supabase/auth";

// The checks, database calls and messages are in src/lib/profile-service.ts, shared with the phone app.
export type SavePreferencesResult = ServiceResult;

export async function savePreferencesAction(rawPreferences: unknown): Promise<SavePreferencesResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: profileSignInErrors.savePreferences };
  const result = await savePreferences(context, rawPreferences);
  if (result.ok) refresh();
  return result;
}
