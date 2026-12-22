import { describe, expect, it } from "vitest";
import { mealTotals } from "./meal";
import type { DayMeal } from "./overview-data";
import { usualMeals } from "./usual-meals";

const today = "2026-12-22";
const none = { allergyTags: [], avoidedFoodIds: [] };
const nutrition = { kcal_per_100g: 100, protein_g_per_100g: 10, carbs_g_per_100g: 10, fat_g_per_100g: 2, fiber_g_per_100g: 1 };
const foods = { oats: "Oats, dry", milk: "Milk, whole", rice: "Rice, white", egg: "Egg, fried", kale: "Kale, raw" };

function meal(date: string, label: string, ids: (keyof typeof foods)[], { grams = 100, eaten = true } = {}): DayMeal {
  return {
    id: `${date} ${label}`, label, meal_date: date, from_plan: false, eaten,
    totals: mealTotals(ids.map(() => ({ food: nutrition, grams }))),
    items: ids.map((id) => ({ food_id: id, name: foods[id], grams, diet_tags: id === "milk" ? ["dairy"] : [] })),
  };
}

describe("usualMeals", () => {
  const oats = [meal("2026-12-19", "Meal 1", ["oats", "milk"]), meal("2026-12-21", "Meal 1", ["milk", "oats"], { grams: 150 })];

  it("offers a meal with an own food only while no allergy is saved, because the app cannot check it", () => {
    const own = oats.map((usual) => ({ ...usual, items: usual.items.map((item) => (item.food_id === "oats" ? { ...item, name: "Lola's Oats", own: true } : { ...item, diet_tags: [] })) }));
    expect(usualMeals(own, today, none).map((usual) => usual.name)).toEqual(["Milk, Lola's Oats"]);
    expect(usualMeals(own, today, { allergyTags: ["soy"], avoidedFoodIds: [] })).toEqual([]);
    expect(usualMeals(own, today, { allergyTags: [], avoidedFoodIds: ["oats"] })).toEqual([]);
  });

  it("offers a meal eaten on two days, with its latest amounts", () => {
    expect(usualMeals(oats, today, none)).toEqual([{ mealId: "2026-12-21 Meal 1", name: "Milk, oats", kcal: 300 }]);
  });

  it("leaves out a meal eaten once, twice on one day, or only planned", () => {
    expect(usualMeals(oats.slice(1), today, none)).toEqual([]);
    expect(usualMeals([meal("2026-12-21", "Meal 1", ["oats"]), meal("2026-12-21", "Meal 2", ["oats"])], today, none)).toEqual([]);
    expect(usualMeals([oats[0], meal("2026-12-21", "Meal 1", ["oats", "milk"], { eaten: false })], today, none)).toEqual([]);
  });

  it("leaves out a meal that is on today already, eaten or planned, whatever its amounts", () => {
    expect(usualMeals([...oats, meal(today, "Meal 1", ["oats", "milk"], { grams: 80, eaten: false })], today, none)).toEqual([]);
  });

  it("never offers a food the user avoids or is allergic to", () => {
    expect(usualMeals(oats, today, { allergyTags: ["dairy"], avoidedFoodIds: [] })).toEqual([]);
    expect(usualMeals(oats, today, { allergyTags: [], avoidedFoodIds: ["oats"] })).toEqual([]);
  });

  it("puts the most usual first and shows at most two", () => {
    const days = ["2026-12-18", "2026-12-19", "2026-12-20"];
    const list = [
      ...days.slice(1).map((date) => meal(date, "Meal 1", ["oats"])),
      ...days.map((date) => meal(date, "Meal 2", ["rice", "egg"])),
      ...days.slice(1).map((date) => meal(date, "Meal 3", ["kale"])),
    ].sort((a, b) => a.meal_date.localeCompare(b.meal_date));
    expect(usualMeals(list, today, none).map((usual) => usual.name)).toEqual(["Rice, egg", "Oats"]);
  });

  it("offers fewer as the day fills up, so Today stays short", () => {
    const past = [...oats, meal("2026-12-20", "Meal 2", ["egg"]), meal("2026-12-21", "Meal 2", ["egg"])].sort((a, b) => a.meal_date.localeCompare(b.meal_date));
    const day = (count: number) => Array.from({ length: count }, (_, index) => meal(today, `Meal ${index + 1}`, ["rice"]));
    expect([0, 2, 3, 4, 6].map((count) => usualMeals([...past, ...day(count)], today, none).length)).toEqual([2, 2, 1, 0, 0]);
  });
});
