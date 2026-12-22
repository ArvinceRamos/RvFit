import { calculationConfig } from "@/lib/calc/config";
import { mealName } from "@/lib/meal-name";
import type { DayMeal } from "@/lib/overview-data";
import { isExcluded, type Exclusions } from "@/lib/suggestions";

const { min_days, max_shown, max_rows } = calculationConfig.usual_meals;

/** mealId is the latest meal with these foods, so logging it again uses its amounts. */
export type UsualMeal = { mealId: string; name: string; kcal: number };

const foodsKey = (meal: DayMeal) => [...new Set(meal.items.map((item) => item.food_id))].sort().join("|");

/**
 * "Log again" on Today: meals eaten on several of the last days and not saved for today yet, the most usual first.
 * Meals with the same foods are the same meal, whatever the amounts. A meal with a food the user now avoids or is
 * allergic to is never offered. An own food has no allergy tags, so once the user has saved an allergy a meal with one is
 * not offered either: nobody can say it is safe. meals may include today and must be sorted by date, oldest first.
 */
export function usualMeals(meals: readonly DayMeal[], today: string, exclusions: Exclusions): UsualMeal[] {
  const todays = meals.filter((meal) => meal.meal_date === today);
  const onToday = new Set(todays.map(foodsKey));

  const unsure = exclusions.allergyTags.length > 0;
  const usual = new Map<string, { days: Set<string>; latest: DayMeal }>();
  for (const meal of meals) {
    const key = foodsKey(meal);
    if (!meal.eaten || key === "" || meal.meal_date >= today || onToday.has(key)) continue;
    if (meal.items.some((item) => (item.own && unsure) || isExcluded({ id: item.food_id, diet_tags: item.diet_tags }, exclusions))) continue;
    const days = usual.get(key)?.days ?? new Set<string>();
    usual.set(key, { days: days.add(meal.meal_date), latest: meal });
  }
  return [...usual.values()]
    .filter(({ days }) => days.size >= min_days)
    .sort((a, b) => b.days.size - a.days.size || b.latest.meal_date.localeCompare(a.latest.meal_date) || a.latest.label.localeCompare(b.latest.label))
    .slice(0, Math.max(0, Math.min(max_shown, max_rows - todays.length)))
    .map(({ latest }) => ({ mealId: latest.id, name: mealName(latest.items), kcal: latest.totals.kcal }));
}
