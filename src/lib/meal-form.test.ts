import { describe, expect, it } from "vitest";
import {
  MEAL_DRAFTS_STORAGE_KEY,
  clearMealDraft,
  dayName,
  formItemGrams,
  mealBaseline,
  mealDraftKey,
  mealLine,
  newFormItem,
  parseMealDraft,
  readMealDraft,
  sameDraft,
  savedMealView,
  toDraft,
  writeMealDraft,
  type MealDraft,
} from "./meal-form";
import type { BuilderFood } from "./meal-foods";

const rice: BuilderFood = {
  id: "rice",
  name: "Rice",
  role: "carb",
  preparation_state: "cooked",
  diet_tags: [],
  nutrition: { kcal_per_100g: 130, protein_g_per_100g: 2.7, carbs_g_per_100g: 28, fat_g_per_100g: 0.3, fiber_g_per_100g: 0.4 },
  measures: [{ label: "1 cup", grams: 158 }],
  portion_class: null,
  portion_unit_g: null,
};
const foods = new Map([[rice.id, rice]]);
const today = "2026-12-22";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); },
  };
}

describe("amounts", () => {
  it("fills in the last amount used, and leaves a new food blank", () => {
    expect(newFormItem(3, rice, { rice: 200 })).toEqual({ key: 3, food: rice, amount: "200", unit: "grams" });
    expect(newFormItem(3, rice, {}).amount).toBe("");
  });

  it("reads grams and measures, and refuses blank or unknown ones", () => {
    expect(formItemGrams({ food: rice, amount: "200", unit: "grams" })).toEqual({ ok: true, data: 200 });
    expect(formItemGrams({ food: rice, amount: "2", unit: "1 cup" })).toEqual({ ok: true, data: 316 });
    expect(formItemGrams({ food: rice, amount: "", unit: "grams" }).ok).toBe(false);
    expect(formItemGrams({ food: rice, amount: "0", unit: "grams" }).ok).toBe(false);
    expect(formItemGrams({ food: rice, amount: "2", unit: "1 bowl" }).ok).toBe(false);
  });
});

describe("meal details", () => {
  it("names the days near today", () => {
    expect(dayName(today, today)).toBe("Today");
    expect(dayName("2026-12-23", today)).toBe("Tomorrow");
    expect(dayName("2026-12-21", today)).toBe("Yesterday");
    expect(dayName("2026-12-25", today)).toBe("Fri, Dec 25");
    expect(dayName("", today)).toBe("No date");
  });

  it("puts the meal, day and tick in one line", () => {
    expect(mealLine({ label: "Meal 2", date: today, today, eaten: true })).toBe("Meal 2 · Today · Eaten");
    expect(mealLine({ label: null, date: today, today, eaten: false })).toBe("Next free meal · Today · Not eaten yet");
    expect(mealLine({ label: "Meal 1", date: "2026-12-23", today, eaten: false })).toBe("Meal 1 · Tomorrow · Planned");
  });

  it("goes back to the tab that lists the saved meal", () => {
    expect([today, "2026-12-23", "2026-12-21"].map((date) => savedMealView(date, today))).toEqual(["today", "upcoming", "past"]);
  });
});

describe("meal drafts", () => {
  const draft: MealDraft = { date: today, label: null, eaten: null, items: [{ foodId: "rice", amount: "2", unit: "1 cup" }] };

  it("keeps one draft for a new meal and one per edited meal, and clears them one by one", () => {
    const storage = memoryStorage();
    writeMealDraft(storage, mealDraftKey(null), draft);
    writeMealDraft(storage, mealDraftKey("m1"), { ...draft, label: "Meal 1", eaten: true });
    expect(readMealDraft(storage, "new", foods)).toEqual(draft);
    expect(readMealDraft(storage, "edit:m1", foods)?.label).toBe("Meal 1");
    clearMealDraft(storage, "new");
    expect(readMealDraft(storage, "new", foods)).toBeNull();
    clearMealDraft(storage, "edit:m1");
    expect(storage.getItem(MEAL_DRAFTS_STORAGE_KEY)).toBeNull();
  });

  it("drops foods that are gone, and asks again for an amount in a measure that is gone", () => {
    const items = [{ foodId: "gone", amount: "5", unit: "grams" }, { foodId: "rice", amount: "2", unit: "1 bowl" }];
    expect(parseMealDraft({ ...draft, items }, foods)?.items).toEqual([{ foodId: "rice", amount: "", unit: "grams" }]);
    expect(parseMealDraft({ ...draft, items: items.slice(0, 1) }, foods)).toBeNull();
  });

  it("ignores broken drafts", () => {
    for (const value of [null, undefined, "x", {}, { ...draft, date: 1 }, { ...draft, label: 1 }, { ...draft, eaten: "yes" }, { ...draft, items: [null, 1] }]) {
      expect(parseMealDraft(value, foods)).toBeNull();
    }
  });

  it("matches an unchanged saved meal, so it keeps no draft", () => {
    const baseline = mealBaseline({ date: today, label: "Meal 1", eaten: true, items: [{ foodId: "rice", grams: 200 }] }, today, foods);
    const item = { key: 0, food: rice, amount: "200", unit: "grams" };
    expect(sameDraft(toDraft(today, "Meal 1", true, [item]), baseline)).toBe(true);
    expect(sameDraft(toDraft(today, "Meal 1", true, [{ ...item, amount: "150" }]), baseline)).toBe(false);
  });
});
