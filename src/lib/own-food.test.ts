import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { calculationConfig } from "@/lib/calc/config";
import { foodKind, foodState } from "@/lib/food-catalog";
import { checkPlanFoods } from "@/lib/meal-plan-save";
import { toBuilderFood, type BuilderFoodRow } from "@/lib/meal-foods";
import { suggestFoodsByRole } from "@/lib/suggestions";
import { checkOwnFood, emptyOwnFood, ownFoodFields, ownFoodHint, type OwnFoodFields } from "./own-food";

const adobo: OwnFoodFields = { name: " Lola's  Adobo ", grams: "100", kcal: "210", protein: "18", carbs: "4", fat: "13.5", fiber: "" };

describe("checkOwnFood", () => {
  it("saves the numbers as typed per 100 g, and blank fiber as not known", () => {
    expect(checkOwnFood(adobo)).toEqual({
      ok: true,
      data: { name: "Lola's Adobo", kcal_per_100g: 210, protein_g_per_100g: 18, carbs_g_per_100g: 4, fat_g_per_100g: 13.5, fiber_g_per_100g: null },
    });
    expect(checkOwnFood({ ...adobo, fiber: "0" })).toMatchObject({ data: { fiber_g_per_100g: 0 } });
  });

  it("turns a serving from a label into 100 g", () => {
    expect(checkOwnFood({ ...adobo, grams: "30", kcal: "120", protein: "2", carbs: "20", fat: "3.5", fiber: "1" })).toMatchObject({
      data: { kcal_per_100g: 400, protein_g_per_100g: 6.67, carbs_g_per_100g: 66.67, fat_g_per_100g: 11.67, fiber_g_per_100g: 3.33 },
    });
  });

  it("asks for each blank number instead of using 0", () => {
    const blank = checkOwnFood(emptyOwnFood());
    expect(blank).toMatchObject({ ok: false, error: "Enter a name." });
    expect(Object.keys(blank.ok ? {} : blank.problems)).toEqual(["name", "kcal", "protein", "carbs", "fat"]);
    expect(checkOwnFood({ ...adobo, grams: " " })).toMatchObject({ error: "Enter the grams these numbers are for." });
  });

  it("refuses numbers that no food can have", () => {
    for (const wrong of [{ kcal: "1001" }, { protein: "101" }, { carbs: "-1" }, { fat: "abc" }, { fiber: "100.5" }, { grams: "0" }, { grams: "5000" }, { name: "a".repeat(81) }]) {
      const checked = checkOwnFood({ ...adobo, ...wrong });
      expect(Object.keys(checked.ok ? {} : checked.problems), JSON.stringify(wrong)).toEqual(Object.keys(wrong));
    }
    // 30 g of protein in a 25 g serving.
    expect(checkOwnFood({ ...adobo, grams: "25", protein: "30" })).toMatchObject({ ok: false, problems: { protein: expect.stringContaining("not possible") } });
  });

  it("refuses anything that is not the form", () => {
    for (const raw of [null, "x", [], {}, { ...adobo, kcal: 210 }]) expect(checkOwnFood(raw)).toEqual({ ok: false, error: "Food details are invalid.", problems: {} });
  });

  it("has the database's limits", () => {
    const sql = readFileSync("supabase/migrations/20261222040000_rd6_own_foods.sql", "utf8");
    const { max_foods, max_name_length, max_kcal_per_100g, max_g_per_100g } = calculationConfig.own_foods;
    expect(sql).toContain(`f.owner_id = u.owner_id) > ${max_foods}`);
    expect(sql).toContain(`char_length(name) <= ${max_name_length}`);
    expect(sql).toContain(`kcal_per_100g <= ${max_kcal_per_100g}`);
    expect(sql).toContain(`protein_g_per_100g <= ${max_g_per_100g}`);
  });
});

describe("ownFoodHint", () => {
  it("says when the calories do not fit the macros, for the grams typed", () => {
    expect(ownFoodHint(adobo)).toBeNull();
    expect(ownFoodHint({ ...adobo, kcal: "900" })).toContain("about 210 kcal");
    expect(ownFoodHint({ ...adobo, grams: "200", kcal: "900" })).toContain("about 210 kcal");
    expect(ownFoodHint({ ...adobo, kcal: "0" })).toContain("Check the numbers");
  });

  it("lets labels round, and leave out the calories of fiber", () => {
    expect(ownFoodHint({ ...adobo, kcal: "200" })).toBeNull();
    expect(ownFoodHint({ ...adobo, kcal: "40", protein: "2", carbs: "70", fat: "1", fiber: "65" })).toBeNull();
  });

  it("says when the macros weigh more than the food, and stays quiet on an unfinished form", () => {
    expect(ownFoodHint({ ...adobo, kcal: "600", protein: "40", carbs: "60", fat: "20" })).toContain("more than the food weighs");
    expect(ownFoodHint(emptyOwnFood("x"))).toBeNull();
  });
});

describe("the form's start", () => {
  it("takes the name from the search and assumes no number", () => {
    expect(emptyOwnFood(" lumpia ")).toEqual({ name: "Lumpia", grams: "100", kcal: "", protein: "", carbs: "", fat: "", fiber: "" });
  });

  it("shows a saved food again, and saving it unchanged changes nothing", () => {
    const checked = checkOwnFood(adobo);
    if (!checked.ok) throw new Error(checked.error);
    const { name, ...nutrition } = checked.data;
    expect(checkOwnFood(ownFoodFields({ name, nutrition }))).toEqual(checked);
  });
});

describe("an own food in the rest of the app", () => {
  const row: BuilderFoodRow = {
    id: "f1", name: "Protein bar", role: "other", preparation_state: "other", diet_tags: [], portion_class: null, portion_unit_g: null, owner_id: "u1", deleted: false, food_measures: [],
    kcal_per_100g: "400", protein_g_per_100g: "60", carbs_g_per_100g: "30", fat_g_per_100g: "5", fiber_g_per_100g: null,
  };
  const food = toBuilderFood(row);

  it("says whose it is", () => {
    expect(food).toMatchObject({ own: true, deleted: false });
    expect([foodKind(food), foodState(food)]).toEqual(["Your food", "Your food"]);
    const catalog = toBuilderFood({ ...row, role: "protein", preparation_state: "cooked", owner_id: null });
    expect(catalog.own).toBeUndefined();
    expect(foodKind(catalog)).toBe("Protein · Cooked");
  });

  it("is never suggested or planned", () => {
    const none = { allergyTags: [], avoidedFoodIds: [] };
    const groups = suggestFoodsByRole([food], { kcal: 2000, protein_g: 100, carbs_g: 200, fat_g: 60 }, none);
    expect(groups.map((group) => group.status)).toEqual(["none_available", "none_available", "none_available"]);
    const meal = { meal_id: null, meal_date: "2026-12-22", label: "Meal 1", items: [{ food_id: "f1", grams: 100 }], eaten: null };
    expect(checkPlanFoods([meal], [{ ...food, portion_class: null }], none)).toBe("Protein bar is not a Protein, Carbs, or Fats food.");
  });
});
