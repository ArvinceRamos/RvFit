import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { BuilderFood } from "./meal-foods";
import { plannerGroups } from "./meal-planner";
import { plannerQuickPicks, stapleFoods } from "./planner-picks";

const food = (name: string, role = "protein") => ({ id: name, name, role }) as BuilderFood;
const foods = [food("Cod, raw"), food("Milkfish (bangus), cooked"), ...stapleFoods.protein.map((name) => food(name)), food("Olive oil", "fat")];

describe("plannerQuickPicks", () => {
  it("puts the user's own foods first, then staples, without repeats", () => {
    const picks = plannerQuickPicks(foods, ["Milkfish (bangus), cooked", "Olive oil", "Egg, whole, hard-boiled", "gone"], "protein");
    expect(picks.map((pick) => pick.name)).toEqual(["Milkfish (bangus), cooked", "Egg, whole, hard-boiled", "Chicken breast, roasted", "Tuna, light, canned in water", "Ground beef, 90% lean, cooked"]);
  });

  it("shows staples to someone with no meals, and skips a food that was left out", () => {
    expect(plannerQuickPicks(foods, [], "protein", 2).map((pick) => pick.name)).toEqual(stapleFoods.protein.slice(0, 2));
    const withoutEggs = foods.filter((item) => !item.name.startsWith("Egg"));
    expect(plannerQuickPicks(withoutEggs, [], "protein", 2).map((pick) => pick.name)).toEqual(["Chicken breast, roasted", "Tuna, light, canned in water"]);
  });

  it("only names foods that are in the catalog, in the right group", () => {
    const catalog = readFileSync("docs/phase2-usda-mapping.csv", "utf8").split("\n");
    for (const group of plannerGroups) {
      for (const name of stapleFoods[group]) expect(catalog.some((line) => line.startsWith(`"${name}",${group},`) || line.startsWith(`${name},${group},`)), name).toBe(true);
    }
  });
});
