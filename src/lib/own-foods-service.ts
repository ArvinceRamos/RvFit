// Saves and deletes of a user's own foods, shared by the website's server actions (src/app/foods/actions.ts) and the
// phone app (mobile/src/services/foods.ts). The database fixes the owner, the role and the empty allergy tags, and
// row-level security keeps every write to the user's own rows. Each caller checks who is signed in first.
import { calculationConfig } from "@/lib/calc/config";
import { escapeLikePattern } from "@/lib/food-catalog";
import { logError } from "@/lib/log";
import { isUuid } from "@/lib/meal";
import { builderFoodColumns, nutritionFromRow, toBuilderFood, type BuilderFood, type BuilderFoodRow } from "@/lib/meal-foods";
import { checkOwnFood, type OwnFoodProblems, type OwnFoodRow } from "@/lib/own-food";
import type { DbClient, ServiceContext, ServiceResult } from "@/lib/service-context";

/** What the callers say when nobody is signed in. */
export const ownFoodSignInErrors = {
  save: "You must be signed in to save a food.",
  delete: "You must be signed in to delete a food.",
} as const;

export type SaveOwnFoodResult = { ok: true; food: BuilderFood } | { ok: false; error: string; problems?: OwnFoodProblems };

const saveError = "Your food could not be saved. Please try again.";
const notFound = "That food was not found.";

/** One of the user's own foods, or null. Deleted foods and catalog foods are not found. */
export async function loadOwnFood(supabase: DbClient, id: unknown): Promise<BuilderFood | null | "error"> {
  if (!isUuid(id)) return null;
  const { data, error } = await supabase.from("foods").select(builderFoodColumns).eq("id", id).eq("deleted", false).not("owner_id", "is", null).maybeSingle();
  if (error) {
    logError("ownFoods.load", error);
    return "error";
  }
  return data ? toBuilderFood(data as unknown as BuilderFoodRow) : null;
}

// A new food whose name is taken: the same food sent again after a lost reply, or null when the numbers differ.
async function findResentFood(supabase: DbClient, food: OwnFoodRow): Promise<BuilderFood | null> {
  const { data } = await supabase
    .from("foods")
    .select(builderFoodColumns)
    .not("owner_id", "is", null)
    .eq("deleted", false)
    .ilike("name", escapeLikePattern(food.name))
    .maybeSingle();
  if (!data) return null;
  const row = data as unknown as BuilderFoodRow;
  const saved = nutritionFromRow(row);
  return (Object.keys(saved) as (keyof typeof saved)[]).every((key) => saved[key] === food[key]) ? toBuilderFood(row) : null;
}

/** id is null for a new food. rawFields is the form as typed (OwnFoodFields). */
export async function saveOwnFood({ supabase }: ServiceContext, id: unknown, rawFields: unknown): Promise<SaveOwnFoodResult> {
  if (id !== null && !isUuid(id)) return { ok: false, error: notFound };
  const checked = checkOwnFood(rawFields);
  if (!checked.ok) return checked;
  const food = checked.data;

  const { data, error } = id === null
    ? await supabase.from("foods").insert(food).select(builderFoodColumns).maybeSingle()
    : await supabase.from("foods").update(food).eq("id", id).eq("deleted", false).select(builderFoodColumns).maybeSingle();
  if (error?.code === "23505") {
    const resent = id === null ? await findResentFood(supabase, food) : null;
    if (resent) return { ok: true, food: resent };
    const taken = `You already have a food called ${food.name}. Use another name, or change that one in Browse foods.`;
    return { ok: false, error: taken, problems: { name: taken } };
  }
  if (error?.code === "54000") {
    return { ok: false, error: `You can keep ${calculationConfig.own_foods.max_foods} foods of your own. Deleted foods that are still in a meal count too.` };
  }
  if (error) {
    logError("ownFoods.save", error);
    return { ok: false, error: saveError };
  }
  // Row-level security hides a catalog food or another user's food from the update, so nothing comes back.
  if (!data) return { ok: false, error: id === null ? saveError : notFound };
  return { ok: true, food: toBuilderFood(data as unknown as BuilderFoodRow) };
}

/** Removes the food. One that a meal still has is hidden instead, so the meal keeps its name and numbers. */
export async function deleteOwnFood({ supabase }: ServiceContext, id: unknown): Promise<ServiceResult> {
  if (!isUuid(id)) return { ok: false, error: notFound };
  let { data, error } = await supabase.from("foods").delete().eq("id", id).select("id");
  if (error?.code === "23503") {
    ({ data, error } = await supabase.from("foods").update({ deleted: true }).eq("id", id).select("id"));
  }
  if (error) {
    logError("ownFoods.delete", error);
    return { ok: false, error: "The food could not be deleted. Please try again." };
  }
  return data && data.length > 0 ? { ok: true } : { ok: false, error: notFound };
}
