"use server";

import { refresh } from "next/cache";
import { deleteWeighIn, loadWeightChart, profileSignInErrors, type WeightChartResult } from "@/lib/profile-service";
import type { ServiceResult } from "@/lib/service-context";
import { getServiceContext } from "@/lib/supabase/auth";

// The checks, database calls and messages are in src/lib/profile-service.ts, shared with the phone app.
export type { WeightChartResult };
export type DeleteWeighInResult = ServiceResult;

// The page renders the first chart range on the server; this loads the others when the user picks one.
export async function loadWeightChartAction(range: unknown): Promise<WeightChartResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: profileSignInErrors.weightChart };
  return loadWeightChart(context, range);
}

export async function deleteWeighInAction(weighInId: unknown): Promise<DeleteWeighInResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: profileSignInErrors.deleteWeighIn };
  const result = await deleteWeighIn(context, weighInId);
  if (result.ok) refresh();
  return result;
}
