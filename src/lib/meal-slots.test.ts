import { describe, expect, it } from "vitest";
import { copyDayLabels, firstFreeMealLabel, isMealLabel, mealLabels, mealsToCopy, takenMealLabels } from "./meal-slots";

describe("meal labels", () => {
  it("offers Meal 1 to Meal 6 only", () => {
    expect(mealLabels).toEqual(["Meal 1", "Meal 2", "Meal 3", "Meal 4", "Meal 5", "Meal 6"]);
    expect(isMealLabel("Meal 6")).toBe(true);
    expect(isMealLabel("Meal 7")).toBe(false);
    expect(isMealLabel("breakfast")).toBe(false);
  });

  it("lists which numbered labels are taken and ignores old labels", () => {
    expect(takenMealLabels(["Meal 3", "breakfast", "Meal 1"])).toEqual(["Meal 1", "Meal 3"]);
    expect(takenMealLabels([])).toEqual([]);
  });
});

describe("firstFreeMealLabel", () => {
  it("picks the first unused label, or null when all six are used", () => {
    expect(firstFreeMealLabel([])).toBe("Meal 1");
    expect(firstFreeMealLabel(["Meal 1", "Meal 3"])).toBe("Meal 2");
    expect(firstFreeMealLabel(["Meal 1", "Meal 2", "Meal 3", "Meal 4", "Meal 5", "Meal 6"])).toBeNull();
  });
});

describe("mealsToCopy", () => {
  const meal = (label: string, ...items: [string, number | string][]) => ({ label, meal_items: items.map(([food_id, grams]) => ({ food_id, grams })) });

  it("copies every meal with foods when the new date has none of them", () => {
    const from = [meal("Meal 1", ["egg", 100]), meal("Meal 2"), meal("Meal 3", ["rice", 150])];
    expect(mealsToCopy(from, [meal("Meal 1", ["egg", 50])]).map((m) => m.label)).toEqual(["Meal 1", "Meal 3"]);
  });

  it("skips meals already there with the same foods and grams, in any order", () => {
    const from = [meal("Meal 1", ["egg", "100.00"], ["rice", 150]), meal("Meal 2", ["rice", 150])];
    expect(mealsToCopy(from, [meal("Meal 4", ["rice", "150"], ["egg", 100])]).map((m) => m.label)).toEqual(["Meal 2"]);
    // A second copy after the first one finds every meal already there.
    expect(mealsToCopy(from, [meal("Meal 4", ["rice", 150], ["egg", 100]), meal("Meal 3", ["rice", 150])])).toEqual([]);
  });

  it("matches each existing meal once", () => {
    const from = [meal("Meal 1", ["egg", 100]), meal("Meal 2", ["egg", 100])];
    expect(mealsToCopy(from, [meal("Meal 1", ["egg", 100])]).map((m) => m.label)).toEqual(["Meal 2"]);
  });
});

describe("copyDayLabels", () => {
  it("keeps labels that are free on the new date", () => {
    expect(copyDayLabels(["Meal 1", "Meal 3"], [])).toEqual(["Meal 1", "Meal 3"]);
  });

  it("moves taken or free-text labels to the next free ones, in order", () => {
    expect(copyDayLabels(["Meal 1", "Meal 2"], ["Meal 1"])).toEqual(["Meal 3", "Meal 2"]);
    expect(copyDayLabels(["Breakfast", "Meal 1"], [])).toEqual(["Meal 2", "Meal 1"]);
  });

  it("is null when there are not enough free labels", () => {
    expect(copyDayLabels(["Meal 1", "Meal 2"], ["Meal 1", "Meal 2", "Meal 3", "Meal 4", "Meal 5"])).toBeNull();
    expect(copyDayLabels(["Meal 1", "Meal 2", "Meal 3", "Meal 4", "Meal 5", "Meal 6"], ["Meal 1", "Meal 2", "Meal 3", "Meal 4", "Meal 5", "Meal 6"])).toBeNull();
  });
});
