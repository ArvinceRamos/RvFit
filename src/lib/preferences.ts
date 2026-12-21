import type { Result } from "@/lib/calc/calculate";

export const dietTags = [
  "meat",
  "fish",
  "shellfish",
  "dairy",
  "egg",
  "gluten",
  "peanuts",
  "tree_nuts",
  "soy",
  "sesame",
] as const;
export const experiences = ["beginner", "intermediate"] as const;
export const equipmentOptions = ["bodyweight", "dumbbell_only", "gym"] as const;

export type DietTag = (typeof dietTags)[number];
export type Experience = (typeof experiences)[number];
export type Equipment = (typeof equipmentOptions)[number];

export const allergenNotice =
  "Only these allergens are filtered. Other allergens are not filtered, so always check food labels.";

export const dietTagLabels: Record<DietTag, string> = {
  meat: "Meat",
  fish: "Fish",
  shellfish: "Shellfish",
  dairy: "Dairy",
  egg: "Egg",
  gluten: "Gluten",
  peanuts: "Peanuts",
  tree_nuts: "Tree nuts",
  soy: "Soy",
  sesame: "Sesame",
};

export const experienceLabels: Record<Experience, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
};

export const equipmentLabels: Record<Equipment, string> = {
  bodyweight: "Bodyweight only",
  dumbbell_only: "Dumbbells only",
  gym: "Gym",
};

const trainingDayRanges: Record<Experience, { min: number; max: number }> = {
  beginner: { min: 2, max: 6 },
  intermediate: { min: 2, max: 6 },
};

export function trainingDayOptions(experience: Experience): number[] {
  const { min, max } = trainingDayRanges[experience];
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
}

// Food settings and the training plan are two forms. Each has its own check and its own save, and neither
// carries the other's fields, so saving one can never change the other.
export type FoodSettingsValues = { allergyTags: DietTag[]; avoidedFoodIds: string[] };
export type TrainingPlanValues = { experience: Experience; equipment: Equipment; trainingDays: number };

export type ValidFoodSettings = { allergy_tags: DietTag[]; avoided_food_ids: string[] };
export type ValidTrainingPlan = { experience: Experience; equipment: Equipment; training_days: number };

// Only offer allergy options that appear on at least one catalog food, in a fixed order.
export function availableAllergyTags(catalogTagLists: (string[] | null)[]): DietTag[] {
  const present = new Set(catalogTagLists.flatMap((tags) => tags ?? []));
  return dietTags.filter((tag) => present.has(tag));
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function failure(error: string): Result<never> {
  return { ok: false, error };
}

export function validateFoodSettings(raw: unknown, offeredTags: readonly string[]): Result<ValidFoodSettings> {
  if (!raw || typeof raw !== "object") return failure("Food settings are invalid.");
  const input = raw as Record<string, unknown>;

  if (!isStringArray(input.allergyTags) || !isStringArray(input.avoidedFoodIds)) {
    return failure("Food settings are invalid.");
  }
  const allergyTags = [...new Set(input.allergyTags)];
  if (allergyTags.some((tag) => !offeredTags.includes(tag))) {
    return failure("Choose only the allergy options shown.");
  }

  const avoidedFoodIds = [...new Set(input.avoidedFoodIds)];
  if (avoidedFoodIds.some((id) => !uuidPattern.test(id))) {
    return failure("Choose foods from the list.");
  }

  return { ok: true, data: { allergy_tags: allergyTags as DietTag[], avoided_food_ids: avoidedFoodIds } };
}

export function validateTrainingPlan(raw: unknown): Result<ValidTrainingPlan> {
  if (!raw || typeof raw !== "object") return failure("Training plan details are invalid.");
  const input = raw as Record<string, unknown>;

  const experience = experiences.find((value) => value === input.experience);
  if (!experience) return failure("Choose beginner or intermediate.");
  const equipment = equipmentOptions.find((value) => value === input.equipment);
  if (!equipment) return failure("Choose your equipment.");

  const trainingDays = input.trainingDays;
  if (typeof trainingDays !== "number" || !trainingDayOptions(experience).includes(trainingDays)) {
    const { min, max } = trainingDayRanges[experience];
    return failure(`Training days must be a whole number from ${min} to ${max} for ${experience}.`);
  }

  return { ok: true, data: { experience, equipment, training_days: trainingDays } };
}

export function diffAvoidedFoods(current: string[], next: string[]): { toAdd: string[]; toRemove: string[] } {
  const currentSet = new Set(current);
  const nextSet = new Set(next);
  return {
    toAdd: next.filter((id) => !currentSet.has(id)),
    toRemove: current.filter((id) => !nextSet.has(id)),
  };
}

type ReadResult<T> = { data: T | null; error: unknown };

export type FoodSettingsData = {
  foods: { id: string; name: string; role: string; preparation_state: string; diet_tags: string[] | null }[];
  offeredTags: DietTag[];
  initial: FoodSettingsValues;
};

/**
 * Builds the Food settings form values from the three reads.
 * Returns null if any read failed. Showing empty values after a failed read would let
 * Save overwrite the user's real allergy tags and avoided foods.
 */
export function foodSettingsData(
  catalog: ReadResult<FoodSettingsData["foods"]>,
  saved: ReadResult<{ allergy_tags: string[] | null }>,
  avoided: ReadResult<{ food_id: string }[]>,
): FoodSettingsData | null {
  if (catalog.error || saved.error || avoided.error || !catalog.data || !avoided.data) return null;

  const offeredTags = availableAllergyTags(catalog.data.map((food) => food.diet_tags));
  return {
    foods: catalog.data,
    offeredTags,
    initial: {
      allergyTags: dietTags.filter((tag) => offeredTags.includes(tag) && saved.data?.allergy_tags?.includes(tag)),
      avoidedFoodIds: avoided.data.map((item) => item.food_id),
    },
  };
}

export type SavedTrainingPlan = { experience: string | null; equipment: string | null; training_days: number | null };

/** The saved row also holds allergies, so a row alone does not mean a training plan was chosen. */
export function hasTrainingPlan(row: SavedTrainingPlan | null | undefined): boolean {
  return row != null && row.experience !== null && row.equipment !== null && row.training_days !== null;
}

/** Builds the Training plan form values. Null if the read failed. isSaved is false while the values are only suggestions. */
export function trainingPlanData(saved: ReadResult<SavedTrainingPlan>): { initial: TrainingPlanValues; isSaved: boolean } | null {
  if (saved.error) return null;
  const row = saved.data;
  const experience = experiences.find((value) => value === row?.experience) ?? "beginner";
  const equipment = equipmentOptions.find((value) => value === row?.equipment) ?? "bodyweight";
  const trainingDays = trainingDayOptions(experience).find((days) => days === row?.training_days) ?? 3;
  return { initial: { experience, equipment, trainingDays }, isSaved: hasTrainingPlan(row) };
}
