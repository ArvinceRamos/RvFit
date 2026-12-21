import { describe, expect, it } from "vitest";
import {
  allergenNotice,
  availableAllergyTags,
  diffAvoidedFoods,
  foodSettingsData,
  hasTrainingPlan,
  trainingDayOptions,
  trainingPlanData,
  validateFoodSettings,
  validateTrainingPlan,
} from "./preferences";

const foodId = "0b8b8f3e-6f0a-4a43-9d3e-2f6f3c1f9a11";
const otherFoodId = "7c1d2a90-3a4b-4c55-8e66-1a2b3c4d5e6f";
const offered = ["dairy", "egg", "fish"];

const food = { allergyTags: ["dairy"], avoidedFoodIds: [foodId] };
const training = { experience: "beginner", equipment: "gym", trainingDays: 3 };

describe("allergen notice", () => {
  it("uses the exact required wording", () => {
    expect(allergenNotice).toBe(
      "Only these allergens are filtered. Other allergens are not filtered, so always check food labels.",
    );
  });
});

describe("availableAllergyTags", () => {
  it("offers only tags that appear on a catalog food, in a fixed order", () => {
    expect(availableAllergyTags([["fish"], [], null, ["dairy", "fish"]])).toEqual(["fish", "dairy"]);
  });

  it("offers nothing for an empty catalog", () => {
    expect(availableAllergyTags([])).toEqual([]);
  });

  it("ignores values that are not allowed diet tags", () => {
    expect(availableAllergyTags([["nightshade", "egg"]])).toEqual(["egg"]);
  });
});

describe("trainingDayOptions", () => {
  it("allows 2 to 6 days for a beginner", () => {
    expect(trainingDayOptions("beginner")).toEqual([2, 3, 4, 5, 6]);
  });

  it("allows 2 to 6 days for an intermediate user", () => {
    expect(trainingDayOptions("intermediate")).toEqual([2, 3, 4, 5, 6]);
  });
});

describe("validateFoodSettings", () => {
  it("accepts valid food settings and drops any training answers sent along", () => {
    expect(validateFoodSettings({ ...food, ...training }, offered)).toEqual({
      ok: true,
      data: { allergy_tags: ["dairy"], avoided_food_ids: [foodId] },
    });
  });

  it("removes duplicate tags and foods", () => {
    const result = validateFoodSettings({ allergyTags: ["egg", "egg"], avoidedFoodIds: [foodId, foodId] }, offered);
    expect(result).toMatchObject({ ok: true, data: { allergy_tags: ["egg"], avoided_food_ids: [foodId] } });
  });

  it("rejects an allergy tag the catalog does not offer", () => {
    expect(validateFoodSettings({ ...food, allergyTags: ["sesame"] }, offered)).toMatchObject({ ok: false });
  });

  it("rejects an avoided food that is not a valid id", () => {
    expect(validateFoodSettings({ ...food, avoidedFoodIds: ["chicken"] }, offered)).toMatchObject({ ok: false });
  });

  it("rejects input that is not an object, has wrong field types, or leaves a list out", () => {
    expect(validateFoodSettings(null, offered)).toMatchObject({ ok: false });
    expect(validateFoodSettings({ ...food, allergyTags: "dairy" }, offered)).toMatchObject({ ok: false });
    expect(validateFoodSettings({ ...food, avoidedFoodIds: [1] }, offered)).toMatchObject({ ok: false });
    // A missing list is refused, never read as "no allergies".
    expect(validateFoodSettings({ avoidedFoodIds: [foodId] }, offered)).toMatchObject({ ok: false });
    expect(validateFoodSettings(training, offered)).toMatchObject({ ok: false });
  });
});

describe("validateTrainingPlan", () => {
  it("accepts a valid training plan and drops any food settings sent along", () => {
    expect(validateTrainingPlan({ ...training, ...food })).toEqual({
      ok: true,
      data: { experience: "beginner", equipment: "gym", training_days: 3 },
    });
  });

  it("accepts 5 and 6 training days for a beginner", () => {
    expect(validateTrainingPlan({ ...training, trainingDays: 5 })).toMatchObject({ ok: true });
    expect(validateTrainingPlan({ ...training, trainingDays: 6 })).toMatchObject({ ok: true });
    expect(validateTrainingPlan({ ...training, trainingDays: 7 })).toMatchObject({ ok: false });
  });

  it("accepts 6 training days for an intermediate user", () => {
    expect(validateTrainingPlan({ ...training, experience: "intermediate", trainingDays: 6 })).toMatchObject({ ok: true });
  });

  it("rejects 1 training day, fractional days and text", () => {
    expect(validateTrainingPlan({ ...training, trainingDays: 1 })).toMatchObject({ ok: false });
    expect(validateTrainingPlan({ ...training, trainingDays: 2.5 })).toMatchObject({ ok: false });
    expect(validateTrainingPlan({ ...training, trainingDays: "3" })).toMatchObject({ ok: false });
  });

  it("rejects unknown experience and equipment, and input that is not an object", () => {
    expect(validateTrainingPlan({ ...training, experience: "advanced" })).toMatchObject({ ok: false });
    expect(validateTrainingPlan({ ...training, equipment: "cables" })).toMatchObject({ ok: false });
    expect(validateTrainingPlan(null)).toMatchObject({ ok: false });
    expect(validateTrainingPlan(food)).toMatchObject({ ok: false });
  });
});

describe("diffAvoidedFoods", () => {
  it("finds foods to add and remove", () => {
    expect(diffAvoidedFoods([foodId], [otherFoodId])).toEqual({ toAdd: [otherFoodId], toRemove: [foodId] });
  });

  it("finds nothing to change when the lists match", () => {
    expect(diffAvoidedFoods([foodId, otherFoodId], [otherFoodId, foodId])).toEqual({ toAdd: [], toRemove: [] });
  });
});

const ok = <T,>(data: T) => ({ data, error: null });
const failed = { data: null, error: { message: "network" } };

describe("foodSettingsData", () => {
  const foods = [
    { id: "f1", name: "Peanut butter", role: "fat", preparation_state: "raw", diet_tags: ["peanuts"] },
    { id: "f2", name: "Rice", role: "carb", preparation_state: "cooked", diet_tags: [] },
  ];

  it("returns null when any read fails so blanks can never be saved", () => {
    const saved = ok({ allergy_tags: ["peanuts"] });
    expect(foodSettingsData(failed, saved, ok([]))).toBeNull();
    expect(foodSettingsData(ok(foods), failed, ok([]))).toBeNull();
    expect(foodSettingsData(ok(foods), saved, failed)).toBeNull();
  });

  it("keeps saved allergy tags and avoided foods", () => {
    const data = foodSettingsData(ok(foods), ok({ allergy_tags: ["peanuts"] }), ok([{ food_id: "f2" }]));
    expect(data?.initial).toEqual({ allergyTags: ["peanuts"], avoidedFoodIds: ["f2"] });
  });

  it("starts empty when nothing is saved", () => {
    expect(foodSettingsData(ok(foods), ok(null), ok([]))?.initial).toEqual({ allergyTags: [], avoidedFoodIds: [] });
  });
});

describe("trainingPlanData", () => {
  const suggested = { experience: "beginner", equipment: "bodyweight", trainingDays: 3 };

  it("returns null when the read fails, so a saved plan is never shown as unsaved", () => {
    expect(trainingPlanData(failed)).toBeNull();
  });

  it("keeps the saved plan", () => {
    expect(trainingPlanData(ok({ experience: "intermediate", equipment: "gym", training_days: 4 }))).toEqual({
      initial: { experience: "intermediate", equipment: "gym", trainingDays: 4 },
      isSaved: true,
    });
  });

  it("marks suggestions as unsaved without a row, and with a row that only holds allergies", () => {
    expect(trainingPlanData(ok(null))).toEqual({ initial: suggested, isSaved: false });
    const foodOnly = { experience: null, equipment: null, training_days: null };
    expect(trainingPlanData(ok(foodOnly))).toEqual({ initial: suggested, isSaved: false });
    expect(hasTrainingPlan(foodOnly)).toBe(false);
    expect(hasTrainingPlan(undefined)).toBe(false);
  });
});
