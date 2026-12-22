import { beforeEach, describe, expect, it, vi } from "vitest";
import { testClient } from "@/lib/service-test-client";

vi.mock("@/lib/log", () => ({ logError: vi.fn() }));

const { deleteOwnFood, loadOwnFood, saveOwnFood } = await import("./own-foods-service");

const id = "11111111-1111-4111-8111-111111111111";
const fields = { name: "Lola's Adobo", grams: "100", kcal: "210", protein: "18", carbs: "4", fat: "13.5", fiber: "" };
const values = { name: "Lola's Adobo", kcal_per_100g: 210, protein_g_per_100g: 18, carbs_g_per_100g: 4, fat_g_per_100g: 13.5, fiber_g_per_100g: null };
const row = { id, role: "other", preparation_state: "other", diet_tags: [], portion_class: null, portion_unit_g: null, owner_id: "user-1", deleted: false, food_measures: [], ...values, kcal_per_100g: "210.00" };
const failed = (code: string) => ({ data: null, error: { code, message: "refused" } });
let db: ReturnType<typeof testClient>;

beforeEach(() => {
  db = testClient();
});

describe("own foods service", () => {
  it("adds a food with only its name and nutrition, so the database sets the owner", async () => {
    db.onTable("foods", { data: row, error: null });
    expect(await saveOwnFood(db.context, null, fields)).toMatchObject({ ok: true, food: { id, name: "Lola's Adobo", own: true, nutrition: { kcal_per_100g: 210, fiber_g_per_100g: null } } });
    expect(db.callsTo("foods", "insert")[0].args).toEqual([values]);
  });

  it("changes a food by its id, and says when it is not one of the user's", async () => {
    db.onTable("foods", { data: row, error: null }, { data: null, error: null });
    expect((await saveOwnFood(db.context, id, fields)).ok).toBe(true);
    expect(db.callsTo("foods", "update")[0].args).toEqual([values]);
    expect(db.callsTo("foods", "eq")[0].args).toEqual(["id", id]);
    expect(await saveOwnFood(db.context, id, fields)).toEqual({ ok: false, error: "That food was not found." });
  });

  it("checks the food again before the database is asked", async () => {
    expect(await saveOwnFood(db.context, null, { ...fields, kcal: "" })).toMatchObject({ ok: false, problems: { kcal: "Enter the calories. Use 0 if there is none." } });
    expect((await saveOwnFood(db.context, "nope", fields)).ok).toBe(false);
    expect(db.calls).toEqual([]);
  });

  it("takes the same food sent again after a lost reply as saved, but not another food with its name", async () => {
    db.onTable("foods", failed("23505"), { data: row, error: null });
    expect(await saveOwnFood(db.context, null, fields)).toMatchObject({ ok: true, food: { id } });
    db.onTable("foods", failed("23505"), { data: { ...row, kcal_per_100g: "300.00" }, error: null });
    expect(await saveOwnFood(db.context, null, fields)).toMatchObject({ ok: false, problems: { name: expect.stringContaining("already have a food called Lola's Adobo") } });
    // Renaming a food to a name that is taken never returns the other food.
    db.onTable("foods", failed("23505"));
    expect((await saveOwnFood(db.context, id, fields)).ok).toBe(false);
  });

  it("explains the limit, and hides other errors behind a plain message", async () => {
    db.onTable("foods", failed("54000"), failed("08006"));
    expect(await saveOwnFood(db.context, null, fields)).toMatchObject({ ok: false, error: expect.stringContaining("500 foods") });
    expect(await saveOwnFood(db.context, null, fields)).toEqual({ ok: false, error: "Your food could not be saved. Please try again." });
  });

  it("deletes a food, and hides one that a meal still has", async () => {
    db.onTable("foods", { data: [{ id }], error: null });
    expect(await deleteOwnFood(db.context, id)).toEqual({ ok: true });
    expect(db.callsTo("foods", "update")).toHaveLength(0);
    db.onTable("foods", failed("23503"), { data: [{ id }], error: null });
    expect(await deleteOwnFood(db.context, id)).toEqual({ ok: true });
    expect(db.callsTo("foods", "update")[0].args).toEqual([{ deleted: true }]);
    db.onTable("foods", { data: [], error: null });
    expect(await deleteOwnFood(db.context, id)).toEqual({ ok: false, error: "That food was not found." });
  });

  it("loads only an own food that is not deleted", async () => {
    db.onTable("foods", { data: row, error: null }, { data: null, error: null });
    expect(await loadOwnFood(db.context.supabase, id)).toMatchObject({ id, own: true });
    expect(db.callsTo("foods", "not")[0].args).toEqual(["owner_id", "is", null]);
    expect(db.callsTo("foods", "eq").map((call) => call.args)).toContainEqual(["deleted", false]);
    expect(await loadOwnFood(db.context.supabase, id)).toBeNull();
    expect(await loadOwnFood(db.context.supabase, "x")).toBeNull();
  });
});
