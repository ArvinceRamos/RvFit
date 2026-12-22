import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mealName, shortFoodName } from "./meal-name";

const meal = (...names: string[]) => mealName(names.map((name) => ({ name })));

describe("mealName", () => {
  it("says what is in the meal, without the kitchen details", () => {
    expect(meal("Oats, dry", "Banana, raw", "Greek yogurt, plain, nonfat")).toBe("Oats, banana, Greek yogurt");
    expect(meal("Milkfish (bangus), cooked", "Rice, white, long-grain, cooked")).toBe("Milkfish, rice");
  });

  it("keeps the capitals of a user's own food, and always has a name for it", () => {
    const own = (name: string) => ({ name, own: true });
    expect(mealName([{ name: "Rice, white" }, own("Lola's Adobo"), own("McDonald's Fries (large)"), { name: "Banana, raw" }])).toBe("Rice, Lola's Adobo, McDonald's Fries, banana");
    expect(mealName([{ name: "Rice, white" }, own("(leftovers)"), own(", x")])).toBe("Rice, (leftovers), , x");
  });

  it("says the same food once", () => {
    expect(meal("Rice, white, long-grain, cooked", "Rice, brown, long-grain, cooked", "Egg, fried")).toBe("Rice, egg");
  });

  it("counts the foods that do not fit, but never says 1 more", () => {
    expect(meal("Oats, dry", "Banana, raw", "Honey", "Milk, whole")).toBe("Oats, banana, honey, milk");
    expect(meal("Oats, dry", "Banana, raw", "Honey", "Milk, whole", "Walnuts, raw")).toBe("Oats, banana, honey and 2 more");
  });

  it("is empty for a meal with no foods", () => {
    expect(mealName([])).toBe("");
  });

  it("gives every food in the catalog a short name", () => {
    const seed = readFileSync("supabase/seed.sql", "utf8");
    const names = [...seed.matchAll(/^\t\('[^']+', \d+, '(?:foundation|sr_legacy)', '((?:[^']|'')+)'/gm)].map((match) => match[1]);
    expect(names.length).toBeGreaterThanOrEqual(260);
    for (const name of names) expect(shortFoodName(name), name).toMatch(/^[A-Z][A-Za-z -]{2,24}$/);
  });
});
