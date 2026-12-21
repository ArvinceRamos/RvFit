// Profile, food settings, training plan, weigh-in and name saves shared by the website's server actions
// (src/app/profile, meals/settings, workouts/plan, progress and account actions) and the phone app's services
// (mobile/src/services/profile.ts and account.ts). Each caller checks who is signed in first.
import { calculationConfig } from "@/lib/calc/config";
import { validateDisplayName } from "@/lib/display-name";
import { isUuid } from "@/lib/meal";
import { loadChartWeighIns } from "@/lib/overview-data";
import { availableAllergyTags, diffAvoidedFoods, validateFoodSettings, validateTrainingPlan } from "@/lib/preferences";
import { buildProfileSave } from "@/lib/profile-save";
import type { ChartPoint } from "@/lib/progress-data";
import { readWeighInFields, validateWeighIn, type ValidWeighIn } from "@/lib/weigh-in";
import { isChartRangeKey, rangeStart } from "@/lib/weight-chart";
import { logError } from "@/lib/log";
import { resendWindowMs, type ServiceContext, type ServiceResult } from "@/lib/service-context";

/** What the callers say when nobody is signed in. */
export const profileSignInErrors = {
  saveTarget: "You must be signed in to save a target.",
  saveFoodSettings: "You must be signed in to save food settings.",
  saveTrainingPlan: "You must be signed in to save a training plan.",
  weightChart: "You must be signed in.",
  deleteWeighIn: "You must be signed in to delete a weigh-in.",
  saveWeighIn: "You must be signed in to save a weigh-in.",
  saveName: "You must be signed in to save your name.",
} as const;

// Saves edited details and a new calorie target in one transaction. The target is recalculated here
// from the details, so a number typed or changed on the screen is never saved as is.
export async function saveProfileAndTarget({ supabase }: ServiceContext, raw: unknown): Promise<ServiceResult> {
  const { data: latest, error: latestError } = await supabase
    .from("body_logs")
    .select("weight_kg")
    .not("weight_kg", "is", null)
    .order("logged_at", { ascending: false })
    .limit(1);
  if (latestError) {
    logError("profile.loadLatest", latestError);
    return { ok: false, error: "Your target could not be saved. Please try again." };
  }
  const latestWeightKg = latest?.[0] ? Number(latest[0].weight_kg) : null;

  const built = buildProfileSave(raw, latestWeightKg);
  if (!built.ok) return built;

  const { error } = await supabase.rpc("save_profile_and_target", {
    p_profile: built.data.profile,
    p_target: built.data.target,
    p_body_log: built.data.body_log,
  });
  if (error?.code === "P0002") return { ok: false, error: "Set up your first target before editing it here." };
  if (error) {
    logError("profile.saveTarget", error);
    return { ok: false, error: "Your target could not be saved. Please try again." };
  }
  return { ok: true };
}

// Allergies and the training plan share one user_preferences row. Each save below sends only its own
// columns, and the upsert updates only the columns it is sent, so neither can change the other's data.
// On a first save the other half stays empty: no allergies, or no training plan yet.

const foodSettingsError = "Your food settings could not be saved. Please try again.";

export async function saveFoodSettings({ supabase, userId }: ServiceContext, raw: unknown): Promise<ServiceResult> {
  // Check allergy choices against the real catalog, not against what the screen sent.
  const { data: catalogTags, error: catalogError } = await supabase.from("foods").select("diet_tags");
  if (catalogError) {
    logError("foodSettings.loadCatalog", catalogError);
    return { ok: false, error: foodSettingsError };
  }
  const validated = validateFoodSettings(raw, availableAllergyTags(catalogTags.map((food) => food.diet_tags)));
  if (!validated.ok) return validated;
  const settings = validated.data;

  // Allergy tags are saved first so the safety filter is never left behind by a later failure.
  const { error: saveError } = await supabase.from("user_preferences").upsert({
    user_id: userId,
    allergy_tags: settings.allergy_tags,
    updated_at: new Date().toISOString(),
  });
  if (saveError) {
    logError("foodSettings.save", saveError);
    return { ok: false, error: foodSettingsError };
  }

  const { data: currentAvoided, error: currentError } = await supabase
    .from("user_avoided_foods")
    .select("food_id")
    .eq("user_id", userId);
  if (currentError) {
    logError("foodSettings.loadAvoided", currentError);
    return { ok: false, error: foodSettingsError };
  }

  const { toAdd, toRemove } = diffAvoidedFoods(
    currentAvoided.map((row) => row.food_id),
    settings.avoided_food_ids,
  );
  if (toAdd.length > 0) {
    const { error } = await supabase
      .from("user_avoided_foods")
      .insert(toAdd.map((foodId) => ({ user_id: userId, food_id: foodId })));
    if (error) {
      logError("foodSettings.addAvoided", error);
      return { ok: false, error: foodSettingsError };
    }
  }
  if (toRemove.length > 0) {
    const { error } = await supabase
      .from("user_avoided_foods")
      .delete()
      .eq("user_id", userId)
      .in("food_id", toRemove);
    if (error) {
      logError("foodSettings.removeAvoided", error);
      return { ok: false, error: foodSettingsError };
    }
  }
  return { ok: true };
}

export async function saveTrainingPlan({ supabase, userId }: ServiceContext, raw: unknown): Promise<ServiceResult> {
  const validated = validateTrainingPlan(raw);
  if (!validated.ok) return validated;

  const { error } = await supabase
    .from("user_preferences")
    .upsert({ user_id: userId, ...validated.data, updated_at: new Date().toISOString() });
  if (error) {
    logError("trainingPlan.save", error);
    return { ok: false, error: "Your training plan could not be saved. Please try again." };
  }
  return { ok: true };
}

export type WeightChartResult = { ok: true; points: ChartPoint[] } | { ok: false; error: string };

// Weigh-ins for one chart range, newest first, in kg. Capped by chart_max_weigh_ins.
export async function loadWeightChart({ supabase }: ServiceContext, range: unknown): Promise<WeightChartResult> {
  if (!isChartRangeKey(range)) return { ok: false, error: "Choose a valid range." };

  const points = await loadChartWeighIns(supabase, rangeStart(range, Date.now()), calculationConfig.progress.chart_max_weigh_ins);
  if (!points) {
    logError("progress.loadChart", null);
    return { ok: false, error: "Your weight chart could not be loaded. Please try again." };
  }
  return { ok: true, points };
}

// Row-level security limits the delete to the user's own weigh-ins.
export async function deleteWeighIn({ supabase }: ServiceContext, weighInId: unknown): Promise<ServiceResult> {
  if (!isUuid(weighInId)) return { ok: false, error: "Weigh-in details are invalid." };

  const { data, error } = await supabase.from("body_logs").delete().eq("id", weighInId).select("id");
  if (error) {
    logError("progress.deleteWeighIn", error);
    return { ok: false, error: "The weigh-in could not be deleted. Please try again." };
  }
  if (!data || data.length === 0) return { ok: false, error: "Weigh-in not found." };
  return { ok: true };
}

type SavedWeighIn = { logged_at: string } & Record<keyof ValidWeighIn, number | string | null>;

// The database keeps two decimals, so values that round to the same number are the same.
function isResentWeighIn(saved: SavedWeighIn, sent: ValidWeighIn): boolean {
  if (Date.now() - new Date(saved.logged_at).getTime() > resendWindowMs) return false;
  return (["weight_kg", "waist_cm", "chest_cm", "hips_cm"] as const).every((key) => {
    const [before, now] = [saved[key], sent[key]];
    return before === null || now === null ? before === now : Math.abs(Number(before) - now) < 0.006;
  });
}

export async function saveWeighIn({ supabase, userId }: ServiceContext, rawFields: unknown, preferredUnits: unknown): Promise<ServiceResult> {
  if (preferredUnits !== "metric" && preferredUnits !== "imperial") {
    return { ok: false, error: "Choose metric or imperial units." };
  }
  const fields = readWeighInFields(rawFields);
  if (!fields.ok) return fields;
  const validated = validateWeighIn(fields.data, preferredUnits);
  if (!validated.ok) return validated;

  // The first try may have been saved although its reply was lost (see resendWindowMs). If this cannot be read, save anyway.
  const { data: latest } = await supabase
    .from("body_logs")
    .select("logged_at, weight_kg, waist_cm, chest_cm, hips_cm")
    .order("logged_at", { ascending: false })
    .limit(1);
  if (latest?.[0] && isResentWeighIn(latest[0], validated.data)) return { ok: true };

  const { error } = await supabase.from("body_logs").insert({
    user_id: userId,
    logged_at: new Date().toISOString(),
    ...validated.data,
  });
  if (error) {
    logError("account.saveWeighIn", error);
    return { ok: false, error: "Your weigh-in could not be saved. Please try again." };
  }
  return { ok: true };
}

// Saves the optional name in the signed-in user's auth metadata. Nothing is stored in our tables.
export async function saveDisplayName({ supabase }: ServiceContext, raw: unknown): Promise<ServiceResult> {
  const checked = validateDisplayName(raw);
  if (!checked.ok) return checked;

  const { error } = await supabase.auth.updateUser({ data: { display_name: checked.name } });
  if (error) {
    logError("profile.saveName", error);
    return { ok: false, error: "Your name could not be saved. Please try again." };
  }
  return { ok: true };
}
