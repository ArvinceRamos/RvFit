"use server";

import { refresh } from "next/cache";
import { profileSignInErrors, saveFoodSettings } from "@/lib/profile-service";
import type { ServiceResult } from "@/lib/service-context";
import { getServiceContext } from "@/lib/supabase/auth";

// The checks, database calls and messages are in src/lib/profile-service.ts, shared with the phone app.
export async function saveFoodSettingsAction(raw: unknown): Promise<ServiceResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: profileSignInErrors.saveFoodSettings };
  const result = await saveFoodSettings(context, raw);
  if (result.ok) refresh();
  return result;
}
