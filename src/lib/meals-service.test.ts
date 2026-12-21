import { beforeEach, describe, expect, it, vi } from "vitest";
import { testClient } from "@/lib/service-test-client";

vi.mock("@/lib/log", () => ({ logError: vi.fn() }));

const { copyMealDay, copyMealToDate, deleteMeal, loadDayTotalsFor, loadPlanDayMeals, saveMeal, saveMealPlan, setMealEaten } = await import("./meals-service");

const mealId = "11111111-1111-4111-8111-111111111111";
const foodId = "22222222-2222-4222-8222-222222222222";
let db: ReturnType<typeof testClient>;

beforeEach(() => {
  db = testClient();
});

describe("meals service", () => {
  it("saveMeal saves through save_meal, then sets the eaten tick", async () => {
    db.onRpc("save_meal", { data: mealId, error: null });
    const meal = { mealId: null, date: "2026-11-04", label: "Meal 1", eaten: true, items: [{ foodId, grams: 150 }] };
    expect(await saveMeal(db.context, meal)).toEqual({ ok: true, mealId });
    expect(db.rpcCalls).toEqual([
      { name: "save_meal", args: { p_meal_id: null, p_meal_date: "2026-11-04", p_label: "Meal 1", p_items: [{ food_id: foodId, grams: 150 }] } },
    ]);
    expect(db.callsTo("meals", "update")[0].args).toEqual([{ eaten: true }]);
  });

  it("saveMeal takes the same meal sent again after a lost reply as saved, but not another meal", async () => {
    const meal = { mealId: null, date: "2026-11-04", label: "Meal 1", eaten: true, items: [{ foodId, grams: 150 }] };
    const taken = { ok: false, error: "Meal 1 is already used on that date. Choose another label." };
    const saved = (minutesAgo: number, grams: string) => ({
      data: { id: mealId, created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(), meal_items: [{ food_id: foodId, grams }] },
      error: null,
    });
    const clash = { data: null, error: { code: "23505", message: "duplicate" } };
    db.onRpc("save_meal", clash, clash, clash);

    db.onTable("meals", saved(1, "150.00"));
    expect(await saveMeal(db.context, meal)).toEqual({ ok: true, mealId });
    // The tick is set on it, in case only the first half got through.
    expect(db.callsTo("meals", "update")).toHaveLength(1);

    db.onTable("meals", { data: null, error: null }, saved(1, "90.00"));
    expect(await saveMeal(db.context, meal)).toEqual(taken);
  });

  it("copyMealToDate logs the meal again under the first free label", async () => {
    db.onTable("meals", { data: { meal_items: [{ food_id: foodId, grams: "120" }] }, error: null }, { data: [{ label: "Meal 1" }], error: null });
    db.onRpc("save_meal", { data: mealId, error: null });
    expect(await copyMealToDate(db.context, mealId, "2026-11-04")).toEqual({ ok: true, label: "Meal 2" });
    expect(db.rpcCalls[0].args).toMatchObject({ p_meal_id: null, p_meal_date: "2026-11-04", p_label: "Meal 2", p_items: [{ food_id: foodId, grams: 120 }] });
  });

  it("copyMealDay copies a day's meals in one save and clears from_plan", async () => {
    db.onTable("meals", { data: [{ label: "Meal 1", meal_items: [{ food_id: foodId, grams: 100 }] }], error: null }, { data: [], error: null });
    db.onRpc("save_meal_plan", { data: [mealId], error: null });
    expect(await copyMealDay(db.context, "2026-11-03", "2026-11-04")).toEqual({ ok: true, count: 1 });
    expect(db.rpcCalls[0].args).toEqual({ p_meals: [{ meal_date: "2026-11-04", label: "Meal 1", items: [{ food_id: foodId, grams: 100 }] }] });
    expect(db.callsTo("meals", "update")[0].args).toEqual([{ from_plan: false }]);
  });

  it("saveMealPlan saves nothing when saved allergies cannot be read", async () => {
    db.onTable("user_preferences", { data: null, error: { message: "down" } });
    const plan = { meals: [{ date: "2026-11-04", label: "Meal 1", items: [{ foodId, grams: 150 }] }] };
    expect(await saveMealPlan(db.context, plan)).toEqual({ ok: false, error: "Your plan could not be saved. Please try again." });
    expect(db.rpcCalls).toHaveLength(0);
  });

  it("setMealEaten reports a meal that is not found", async () => {
    db.onTable("meals", { data: [], error: null });
    expect(await setMealEaten(db.context, mealId, true)).toEqual({ ok: false, error: "Meal not found." });
  });

  it("deleteMeal deletes the meal by ID", async () => {
    db.onTable("meals", { data: [{ id: mealId }], error: null });
    expect(await deleteMeal(db.context, mealId)).toEqual({ ok: true });
    expect(db.callsTo("meals", "eq")[0].args).toEqual(["id", mealId]);
  });

  it("loadDayTotalsFor leaves out the meal being edited", async () => {
    db.onTable("meals", { data: [{ id: "other", label: "Meal 2", eaten: false, meal_items: [] }], error: null });
    expect(await loadDayTotalsFor(db.context, "2026-11-04", mealId)).toMatchObject({ ok: true, usedLabels: ["Meal 2"] });
    expect(db.callsTo("meals", "neq")[0].args).toEqual(["id", mealId]);
  });

  it("loadPlanDayMeals lists the saved labels for each date of the plan", async () => {
    db.onTable("meals", {
      data: [
        { id: "a", label: "Meal 1", meal_date: "2026-11-04", from_plan: false, eaten: false, created_at: "", meal_items: [] },
        { id: "b", label: "Meal 3", meal_date: "2026-11-04", from_plan: true, eaten: false, created_at: "", meal_items: [] },
      ],
      error: null,
    });
    const result = await loadPlanDayMeals(db.context, "2026-11-04", 2);
    expect(result.ok && result.logged["2026-11-04"].labels).toEqual(["Meal 1", "Meal 3"]);
    expect(db.callsTo("meals", "lte")[0].args).toEqual(["meal_date", "2026-11-05"]);
  });
});
