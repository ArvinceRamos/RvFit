import type { DefaultMacros } from "@/lib/calc/calculate";
import type { ActivityLevel, FormulaBranch } from "@/lib/calc/config";
import { logError } from "@/lib/log";
import type { DbClient } from "@/lib/service-context";
import type { PreferredUnits } from "@/lib/weigh-in";

// The saved target for Me and the saved details for Change target, read the same way by the website and the phone app.

export type SavedProfile = {
  age_years: number | null;
  sex: FormulaBranch | null;
  height_cm: number | null;
  activity: ActivityLevel | null;
  units: PreferredUnits;
};

export type CurrentTarget = {
  source: "calculated" | "manual";
  /** Saved by accepting a target check-in. */
  fromCheckIn: boolean;
  kcal: number;
  goal: "lose" | "maintain" | "gain" | null;
  pace: "gradual" | "steady" | null;
  macros: DefaultMacros;
  created_at: string;
};

export function targetSourceLabel(target: CurrentTarget): string {
  return target.fromCheckIn ? "Adjusted by a check-in" : target.source === "calculated" ? "Calculated from your details" : "Entered by you";
}

/** The newest target, null when none is saved yet. */
export async function loadCurrentTarget(supabase: DbClient): Promise<CurrentTarget | null | "error"> {
  const { data, error } = await supabase
    .from("calorie_targets")
    .select("source, target_kcal, goal, pace, protein_g, carbs_g, fat_g, fiber_g, calculation_inputs, created_at")
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) {
    logError("target.loadCurrent", error);
    return "error";
  }
  const row = data?.[0];
  if (!row) return null;
  const inputs = row.calculation_inputs as Record<string, unknown> | null;
  return {
    source: row.source as CurrentTarget["source"],
    fromCheckIn: Boolean(inputs && typeof inputs === "object" && "check_in" in inputs),
    kcal: Number(row.target_kcal),
    goal: (row.goal as CurrentTarget["goal"]) ?? null,
    pace: (row.pace as CurrentTarget["pace"]) ?? null,
    macros: { protein_g: Number(row.protein_g), carbs_g: Number(row.carbs_g), fat_g: Number(row.fat_g), fiber_g: Number(row.fiber_g) },
    created_at: row.created_at as string,
  };
}

export type TargetFormData = { profile: SavedProfile; current: CurrentTarget; latestWeightKg: number | null };

/** What Change target starts from. Null until a first target is saved, because the form only changes one. */
export async function loadTargetForm(supabase: DbClient): Promise<TargetFormData | null | "error"> {
  const [profile, current, weighIns] = await Promise.all([
    supabase.from("profiles").select("age_years, sex_formula_branch, height_cm, activity_level, preferred_units").maybeSingle(),
    loadCurrentTarget(supabase),
    supabase.from("body_logs").select("weight_kg").not("weight_kg", "is", null).order("logged_at", { ascending: false }).limit(1),
  ]);
  if (profile.error || weighIns.error || current === "error") {
    logError("target.loadForm", profile.error, weighIns.error);
    return "error";
  }
  const row = profile.data;
  if (!row || !current) return null;
  return {
    profile: {
      age_years: row.age_years === null ? null : Number(row.age_years),
      sex: (row.sex_formula_branch as FormulaBranch | null) ?? null,
      height_cm: row.height_cm === null ? null : Number(row.height_cm),
      activity: (row.activity_level as ActivityLevel | null) ?? null,
      units: row.preferred_units === "imperial" ? "imperial" : "metric",
    },
    current,
    latestWeightKg: weighIns.data?.[0] ? Number(weighIns.data[0].weight_kg) : null,
  };
}
