// The Add food form's rules, shared by the website (src/components/meal-builder.tsx) and the phone app
// (mobile/src/features/meal-builder.tsx): default amounts, the one-line meal details, and the draft.
import type { Result } from "@/lib/calc/calculate";
import { clearDraft, readDrafts, writeDraft } from "@/lib/draft-store";
import { isCalendarDate, measureToGrams, parseAmount, validateGrams } from "@/lib/meal";
import type { MealDayView } from "@/lib/meal-days";
import type { BuilderFood } from "@/lib/meal-foods";
import { addDays } from "@/lib/week";

export const gramsUnit = "grams";

// unit is gramsUnit or the label of one of the food's measures.
export type MealFormItem = { key: number; food: BuilderFood; amount: string; unit: string };

/** The grams for an item, or the reason its amount is not usable yet. */
export function formItemGrams(item: Pick<MealFormItem, "food" | "amount" | "unit">): Result<number> {
  const amount = parseAmount(item.amount);
  if (amount === null) return { ok: false, error: "Enter an amount." };
  const unitGrams = item.unit === gramsUnit ? 1 : item.food.measures.find((measure) => measure.label === item.unit)?.grams;
  if (unitGrams === undefined) return { ok: false, error: "Choose a unit." };
  return validateGrams(measureToGrams(unitGrams, amount));
}

/** A food just added: the amount it was last saved with, or blank when it has not been eaten before. */
export function newFormItem(key: number, food: BuilderFood, lastGrams: Record<string, number>): MealFormItem {
  const grams = lastGrams[food.id];
  return { key, food, amount: grams === undefined ? "" : String(grams), unit: gramsUnit };
}

export function dayName(date: string, today: string): string {
  if (date === today) return "Today";
  if (!isCalendarDate(date)) return "No date";
  if (date === addDays(today, 1)) return "Tomorrow";
  if (date === addDays(today, -1)) return "Yesterday";
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric" }).format(new Date(year, month - 1, day));
}

/** The meal's details in one line, for example "Meal 2 · Today · Eaten". */
export function mealLine({ label, date, today, eaten }: { label: string | null; date: string; today: string; eaten: boolean }): string {
  return [label ?? "Next free meal", dayName(date, today), eaten ? "Eaten" : date > today ? "Planned" : "Not eaten yet"].join(" · ");
}

/** The Food tab that lists a meal saved on this date. */
export function savedMealView(date: string, today: string): MealDayView {
  return date > today ? "upcoming" : date < today ? "past" : "today";
}

export const MEAL_DRAFTS_STORAGE_KEY = "rvfit-meal-drafts";

export type MealDraft = {
  date: string;
  // null: not chosen, so the form uses the next free meal and ticks "I ate this" by date.
  label: string | null;
  eaten: boolean | null;
  items: { foodId: string; amount: string; unit: string }[];
};

/** What the form shows with no draft: the saved meal when editing, otherwise an empty one. */
export function mealBaseline(
  initial: { date: string; label: string; eaten: boolean | null; items: readonly { foodId: string; grams: number }[] },
  today: string,
  foodsById: ReadonlyMap<string, BuilderFood>,
): MealDraft {
  return {
    date: initial.date || today,
    label: initial.label || null,
    eaten: initial.eaten,
    items: initial.items.flatMap(({ foodId, grams }) => (foodsById.has(foodId) ? [{ foodId, amount: String(grams), unit: gramsUnit }] : [])),
  };
}

export function toDraft(date: string, label: string | null, eaten: boolean | null, items: readonly MealFormItem[]): MealDraft {
  return { date, label, eaten, items: items.map(({ food, amount, unit }) => ({ foodId: food.id, amount, unit })) };
}

export function draftItems(draft: MealDraft, foodsById: ReadonlyMap<string, BuilderFood>): MealFormItem[] {
  return draft.items.flatMap(({ foodId, amount, unit }, key) => {
    const food = foodsById.get(foodId);
    return food ? [{ key, food, amount, unit }] : [];
  });
}

export function sameDraft(a: MealDraft, b: MealDraft): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function mealDraftKey(mealId: string | null): string {
  return mealId ? `edit:${mealId}` : "new";
}

/** The stored draft, or null when there is none or none of its foods are left. */
export function parseMealDraft(value: unknown, foodsById: ReadonlyMap<string, BuilderFood>): MealDraft | null {
  const draft = value as Record<string, unknown> | null;
  if (typeof draft !== "object" || draft === null) return null;
  if (typeof draft.date !== "string" || !Array.isArray(draft.items)) return null;
  if (draft.label !== null && typeof draft.label !== "string") return null;
  if (draft.eaten !== null && typeof draft.eaten !== "boolean") return null;
  const items = (draft.items as (Record<string, unknown> | null)[]).flatMap((item) => {
    if (typeof item?.foodId !== "string" || typeof item.amount !== "string" || typeof item.unit !== "string") return [];
    const { foodId, amount, unit } = item as MealDraft["items"][number];
    const food = foodsById.get(foodId);
    if (!food) return [];
    // A measure that no longer exists must not turn "2 cups" into 2 grams, so the amount is asked again.
    const known = unit === gramsUnit || food.measures.some((measure) => measure.label === unit);
    return [known ? { foodId, amount, unit } : { foodId, amount: "", unit: gramsUnit }];
  });
  return items.length === 0 ? null : { date: draft.date, label: draft.label, eaten: draft.eaten, items };
}

export function readMealDraft(storage: Storage, key: string, foodsById: ReadonlyMap<string, BuilderFood>): MealDraft | null {
  return parseMealDraft(readDrafts(storage, MEAL_DRAFTS_STORAGE_KEY)[key], foodsById);
}

export function writeMealDraft(storage: Storage, key: string, draft: MealDraft): void {
  writeDraft(storage, MEAL_DRAFTS_STORAGE_KEY, key, draft);
}

export function clearMealDraft(storage: Storage, key: string): void {
  clearDraft(storage, MEAL_DRAFTS_STORAGE_KEY, key);
}
