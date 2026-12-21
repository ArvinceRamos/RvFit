"use server";

import { refresh } from "next/cache";
import { profileSignInErrors, saveTrainingPlan } from "@/lib/profile-service";
import type { ServiceResult } from "@/lib/service-context";
import { getServiceContext } from "@/lib/supabase/auth";

// The checks, database calls and messages are in src/lib/profile-service.ts, shared with the phone app.
export async function saveTrainingPlanAction(raw: unknown): Promise<ServiceResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: profileSignInErrors.saveTrainingPlan };
  const result = await saveTrainingPlan(context, raw);
  if (result.ok) refresh();
  return result;
}
