import { describe, expect, it } from "vitest";
import { lastFoodGrams, pickRecentFoodIds } from "./recent-foods";

describe("pickRecentFoodIds", () => {
  const meals = [{ food_ids: ["egg", "rice"] }, { food_ids: ["rice", "oil", "kale"] }, { food_ids: ["egg", "oats"] }];

  it("keeps the newest-first order without repeats", () => {
    expect(pickRecentFoodIds(meals, [], 10)).toEqual(["egg", "rice", "oil", "kale", "oats"]);
  });

  it("stops at the limit", () => {
    expect(pickRecentFoodIds(meals, [], 3)).toEqual(["egg", "rice", "oil"]);
  });

  it("leaves out avoided foods", () => {
    expect(pickRecentFoodIds(meals, ["rice", "oats"], 10)).toEqual(["egg", "oil", "kale"]);
  });

  it("is empty with no meals", () => {
    expect(pickRecentFoodIds([], [], 8)).toEqual([]);
  });
});

describe("lastFoodGrams", () => {
  it("keeps the grams from the newest meal with each food", () => {
    const meals = [
      { meal_items: [{ food_id: "rice", grams: "200.00" }] },
      { meal_items: [{ food_id: "rice", grams: 150 }, { food_id: "egg", grams: 100 }] },
    ];
    expect(lastFoodGrams(meals)).toEqual({ rice: 200, egg: 100 });
    expect(lastFoodGrams([])).toEqual({});
  });
});
