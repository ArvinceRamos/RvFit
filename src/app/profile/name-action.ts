"use server";

import { refresh } from "next/cache";
import { logError } from "@/lib/log";
import { profileSignInErrors, saveDisplayName } from "@/lib/profile-service";
import type { ServiceResult } from "@/lib/service-context";
import { getServiceContext } from "@/lib/supabase/auth";

export type SaveNameResult = ServiceResult;

// Saves the optional name in the signed-in user's auth metadata (src/lib/profile-service.ts, shared
// with the phone app). Nothing is stored in our tables.
export async function saveDisplayNameAction(raw: unknown): Promise<SaveNameResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: profileSignInErrors.saveName };
  const result = await saveDisplayName(context, raw);
  if (!result.ok) return result;
  // Pages read the name from the session token, so get a new token that carries it. If this fails,
  // the name is still saved and shows once the token is next refreshed (within the hour).
  const { error: refreshError } = await context.supabase.auth.refreshSession();
  if (refreshError) logError("profile.refreshName", refreshError);
  refresh();
  return { ok: true };
}
