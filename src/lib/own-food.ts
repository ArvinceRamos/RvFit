// A user's own food (RD-6): the form's rules, shared by the website, the phone app and the save itself.
// Nutrition is typed as a label has it, for any amount, and saved per 100 g like the catalog's.
import { calculationConfig } from "@/lib/calc/config";
import { parseAmount, roundGrams, validateGrams, type NutritionPer100g } from "@/lib/meal";

const limits = calculationConfig.own_foods;
export const maxFoodNameLength = limits.max_name_length;

/** The one place that says what an own food is not: checked for allergies, or suggested. */
export const ownFoodAllergyNote = "RvFit cannot check your own foods for allergies, so it never suggests them.";
export const ownFoodEditNote = "A change here also corrects the meals that already have this food. If it is a different recipe, add a new food instead.";

/** As typed. Blank fiber means not known. */
export type OwnFoodFields = { name: string; grams: string; kcal: string; protein: string; carbs: string; fat: string; fiber: string };
export type OwnFoodField = keyof OwnFoodFields;
export type OwnFoodRow = { name: string } & NutritionPer100g;
export type OwnFoodProblems = Partial<Record<OwnFoodField, string>>;

const fieldNames = ["name", "grams", "kcal", "protein", "carbs", "fat", "fiber"] as const satisfies readonly OwnFoodField[];

/** An empty form. text is what was typed in the food search. */
export function emptyOwnFood(text = ""): OwnFoodFields {
  const name = text.trim().slice(0, maxFoodNameLength);
  return { name: name.charAt(0).toUpperCase() + name.slice(1), grams: "100", kcal: "", protein: "", carbs: "", fat: "", fiber: "" };
}

export function ownFoodFields(food: { name: string; nutrition: NutritionPer100g }): OwnFoodFields {
  const { kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g, fiber_g_per_100g } = food.nutrition;
  return {
    name: food.name,
    grams: "100",
    kcal: String(kcal_per_100g),
    protein: String(protein_g_per_100g),
    carbs: String(carbs_g_per_100g),
    fat: String(fat_g_per_100g),
    fiber: fiber_g_per_100g === null ? "" : String(fiber_g_per_100g),
  };
}

const nutritionFields = [
  { field: "kcal", what: "calories", unit: "kcal", max: limits.max_kcal_per_100g },
  { field: "protein", what: "protein", unit: "g of protein", max: limits.max_g_per_100g },
  { field: "carbs", what: "carbs", unit: "g of carbs", max: limits.max_g_per_100g },
  { field: "fat", what: "fat", unit: "g of fat", max: limits.max_g_per_100g },
  { field: "fiber", what: "fiber", unit: "g of fiber", max: limits.max_g_per_100g },
] as const;

/** The food as it is saved, or what to fix in each field. Never fills in a number that was not typed. */
export function checkOwnFood(raw: unknown): { ok: true; data: OwnFoodRow } | { ok: false; error: string; problems: OwnFoodProblems } {
  const input = raw as Record<string, unknown> | null;
  if (typeof input !== "object" || input === null || fieldNames.some((name) => typeof input[name] !== "string")) {
    return { ok: false, error: "Food details are invalid.", problems: {} };
  }
  const fields = input as OwnFoodFields;
  const problems: OwnFoodProblems = {};

  const name = fields.name.trim().replace(/\s+/g, " ");
  if (name === "") problems.name = "Enter a name.";
  else if (name.length > maxFoodNameLength) problems.name = `The name can be at most ${maxFoodNameLength} characters.`;

  const amount = parseAmount(fields.grams);
  const grams = validateGrams(amount ?? NaN);
  if (!grams.ok) problems.grams = amount === null ? "Enter the grams these numbers are for." : grams.error;

  const per100: Record<string, number | null> = {};
  for (const { field, what, unit, max } of nutritionFields) {
    const text = fields[field];
    const value = parseAmount(text);
    if (value === null && text.trim() === "") {
      per100[field] = null;
      // A blank is a question, not a zero. Only fiber may stay not known.
      if (field !== "fiber") problems[field] = `Enter the ${what}. Use 0 if there is none.`;
    } else if (value === null) problems[field] = `Enter the ${what} as a number.`;
    else if (value < 0) problems[field] = `The ${what} cannot be less than 0.`;
    else if (grams.ok) {
      per100[field] = roundGrams((value * 100) / grams.data);
      if (per100[field]! > max) {
        problems[field] = `This is over ${max.toLocaleString("en-US")} ${unit} in 100 g, which is not possible. Check the number and the grams.`;
      }
    }
  }

  const first = fieldNames.find((field) => problems[field]);
  if (first) return { ok: false, error: problems[first]!, problems };
  return {
    ok: true,
    data: {
      name,
      kcal_per_100g: per100.kcal!,
      protein_g_per_100g: per100.protein!,
      carbs_g_per_100g: per100.carbs!,
      fat_g_per_100g: per100.fat!,
      fiber_g_per_100g: per100.fiber,
    },
  };
}

/**
 * A plain hint when the numbers do not fit together, or null. It never stops the save and never changes a number:
 * labels round, and alcohol has calories that are not protein, carbs or fat.
 */
export function ownFoodHint(fields: OwnFoodFields): string | null {
  const checked = checkOwnFood({ ...fields, name: "Food" });
  if (!checked.ok) return null;
  const { kcal_per_100g: kcal, protein_g_per_100g: protein, carbs_g_per_100g: carbs, fat_g_per_100g: fat, fiber_g_per_100g: fiber } = checked.data;
  if (protein + carbs + fat > limits.max_g_per_100g + 1) {
    return "Protein, carbs and fat add up to more than the food weighs. Check the grams these numbers are for.";
  }
  // 4, 4 and 9 kcal per gram. Fiber gives less, and some labels leave its calories out.
  const most = protein * 4 + carbs * 4 + fat * 9;
  const least = Math.max(0, most - (fiber ?? 0) * 4);
  const slack = Math.max(limits.hint_kcal, most * limits.hint_fraction);
  if (kcal >= least - slack && kcal <= most + slack) return null;
  const about = Math.round((most * Number(fields.grams)) / 100);
  return `Check the numbers: this much protein, carbs and fat is usually about ${about.toLocaleString("en-US")} kcal. If the label says so, you can still save it.`;
}
