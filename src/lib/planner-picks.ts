import type { BuilderFood } from "@/lib/meal-foods";
import type { PlannerGroup } from "@/lib/meal-planner";

// Foods most people know, most common first. More than are shown, so avoided foods leave some.
export const stapleFoods: Record<PlannerGroup, readonly string[]> = {
  protein: ["Chicken breast, roasted", "Egg, whole, hard-boiled", "Tuna, light, canned in water", "Ground beef, 90% lean, cooked", "Pork loin chop, cooked", "Tofu, firm", "Lentils, cooked"],
  carb: ["Rice, white, long-grain, cooked", "Bread, whole-wheat", "Potato, boiled", "Oatmeal, cooked", "Pasta, enriched, cooked", "Sweet potato, baked"],
  fat: ["Olive oil", "Peanut butter, smooth", "Avocado, raw", "Cheese, cheddar", "Almonds, raw", "Sunflower seed kernels, dried"],
};

/**
 * One-tap foods for a planner group: the user's own recent foods first, then staples. foods must already
 * leave out allergies and avoided foods.
 */
export function plannerQuickPicks(foods: readonly BuilderFood[], recentFoodIds: readonly string[], group: PlannerGroup, limit = 5): BuilderFood[] {
  const inGroup = foods.filter((food) => food.role === group);
  const recent = recentFoodIds.flatMap((id) => inGroup.find((food) => food.id === id) ?? []);
  const staples = stapleFoods[group].flatMap((name) => inGroup.find((food) => food.name === name) ?? []);
  return [...new Set([...recent, ...staples])].slice(0, limit);
}
