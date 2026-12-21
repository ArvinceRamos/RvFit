// "Recent foods" in the meal builder: distinct foods from the user's latest saved meals, newest first.
// Avoided foods are left out. meals must already be sorted newest first.
export function pickRecentFoodIds(
  meals: readonly { food_ids: readonly string[] }[],
  avoidedFoodIds: readonly string[],
  limit: number,
): string[] {
  const avoided = new Set(avoidedFoodIds);
  const picked: string[] = [];
  for (const meal of meals) {
    for (const id of meal.food_ids) {
      if (picked.length >= limit) return picked;
      if (!avoided.has(id) && !picked.includes(id)) picked.push(id);
    }
  }
  return picked;
}

/** The grams of each food in the latest meal that has it, by food ID, the latest food first. meals must be sorted newest first. */
export function lastFoodGrams(meals: readonly { meal_items: readonly { food_id: string; grams: number | string }[] }[]): Record<string, number> {
  const grams: Record<string, number> = {};
  for (const meal of meals) for (const item of meal.meal_items) grams[item.food_id] ??= Number(item.grams);
  return grams;
}
