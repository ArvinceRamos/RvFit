import * as foods from "@/lib/own-foods-service";
import { ownFoodSignInErrors, type SaveOwnFoodResult } from "@/lib/own-foods-service";
import { currentContext, type ActionResult } from "./session";

// The app's side of src/app/foods/actions.ts. The checks, database calls and messages are in
// src/lib/own-foods-service.ts, shared with the website; this adds the signed-in check.
export async function saveOwnFood(id: string | null, fields: unknown): Promise<SaveOwnFoodResult> {
  const context = await currentContext();
  return context ? foods.saveOwnFood(context, id, fields) : { ok: false, error: ownFoodSignInErrors.save };
}

export async function deleteOwnFood(id: string): Promise<ActionResult> {
  const context = await currentContext();
  return context ? foods.deleteOwnFood(context, id) : { ok: false, error: ownFoodSignInErrors.delete };
}
