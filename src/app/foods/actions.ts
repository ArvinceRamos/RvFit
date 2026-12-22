"use server";

import { refresh } from "next/cache";
import { deleteOwnFood, ownFoodSignInErrors, saveOwnFood, type SaveOwnFoodResult } from "@/lib/own-foods-service";
import type { ServiceResult } from "@/lib/service-context";
import { getServiceContext } from "@/lib/supabase/auth";

// The checks, database calls and messages are in src/lib/own-foods-service.ts, shared with the phone app.
export async function saveOwnFoodAction(id: unknown, fields: unknown): Promise<SaveOwnFoodResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: ownFoodSignInErrors.save };
  const result = await saveOwnFood(context, id, fields);
  // The page's food list gets the food, so a draft that has it still finds it after a visit elsewhere.
  if (result.ok) refresh();
  return result;
}

export async function deleteOwnFoodAction(id: unknown): Promise<ServiceResult> {
  const context = await getServiceContext();
  if (!context) return { ok: false, error: ownFoodSignInErrors.delete };
  return deleteOwnFood(context, id);
}
