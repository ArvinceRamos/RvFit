import { beforeEach, describe, expect, it, vi } from "vitest";
import { testClient } from "@/lib/service-test-client";

vi.mock("@/lib/log", () => ({ logError: vi.fn() }));

const { deleteWeighIn, loadWeightChart, saveDisplayName, savePreferences, saveProfileAndTarget, saveWeighIn } = await import("./profile-service");

const keepFood = "33333333-3333-4333-8333-333333333333";
const dropFood = "44444444-4444-4444-8444-444444444444";
let db: ReturnType<typeof testClient>;

beforeEach(() => {
  db = testClient();
});

describe("profile service", () => {
  it("saveProfileAndTarget saves nothing when the latest weigh-in cannot be read", async () => {
    db.onTable("body_logs", { data: null, error: { message: "down" } });
    expect(await saveProfileAndTarget(db.context, {})).toEqual({ ok: false, error: "Your target could not be saved. Please try again." });
    expect(db.rpcCalls).toHaveLength(0);
  });

  it("savePreferences saves the choices, then adds and removes avoided foods for the signed-in user", async () => {
    db.onTable("foods", { data: [{ diet_tags: [] }], error: null });
    db.onTable("user_avoided_foods", { data: [{ food_id: dropFood }], error: null });
    const preferences = { allergyTags: [], avoidedFoodIds: [keepFood], experience: "beginner", equipment: "gym", trainingDays: 3 };
    expect(await savePreferences(db.context, preferences)).toEqual({ ok: true });
    expect(db.callsTo("user_preferences", "upsert")[0].args[0]).toMatchObject({ user_id: "user-1", experience: "beginner", equipment: "gym", training_days: 3 });
    expect(db.callsTo("user_avoided_foods", "insert")[0].args[0]).toEqual([{ user_id: "user-1", food_id: keepFood }]);
    expect(db.callsTo("user_avoided_foods", "in")[0].args).toEqual(["food_id", [dropFood]]);
  });

  it("loadWeightChart returns the range's weigh-ins in kg", async () => {
    db.onTable("body_logs", { data: [{ logged_at: "2026-11-01T08:00:00Z", weight_kg: "80.5" }], error: null });
    expect(await loadWeightChart(db.context, "30")).toEqual({ ok: true, points: [{ logged_at: "2026-11-01T08:00:00Z", weight_kg: 80.5 }] });
  });

  it("deleteWeighIn reports a weigh-in that is not found", async () => {
    db.onTable("body_logs", { data: [], error: null });
    expect(await deleteWeighIn(db.context, keepFood)).toEqual({ ok: false, error: "Weigh-in not found." });
  });

  it("saveWeighIn saves the weigh-in for the signed-in user", async () => {
    expect(await saveWeighIn(db.context, { weight: "81.4", waist: "", chest: "", hips: "" }, "metric")).toEqual({ ok: true });
    expect(db.callsTo("body_logs", "insert")[0].args[0]).toMatchObject({ user_id: "user-1", weight_kg: 81.4 });
  });

  it("saveWeighIn takes the same weigh-in sent again after a lost reply as saved", async () => {
    const fields = { weight: "81.4", waist: "", chest: "", hips: "" };
    const saved = (minutesAgo: number, weight_kg: string) => ({
      data: [{ logged_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(), weight_kg, waist_cm: null, chest_cm: null, hips_cm: null }],
      error: null,
    });
    db.onTable("body_logs", saved(1, "81.40"));
    expect(await saveWeighIn(db.context, fields, "metric")).toEqual({ ok: true });
    expect(db.callsTo("body_logs", "insert")).toHaveLength(0);

    // Another weight, or the same weight later, is a new weigh-in.
    db.onTable("body_logs", saved(1, "82.00"), { error: null }, saved(60, "81.40"));
    await saveWeighIn(db.context, fields, "metric");
    await saveWeighIn(db.context, fields, "metric");
    expect(db.callsTo("body_logs", "insert")).toHaveLength(2);
  });

  it("saveDisplayName saves the trimmed name in the auth metadata", async () => {
    expect(await saveDisplayName(db.context, "  Sam  ")).toEqual({ ok: true });
    expect(db.client.auth.updateUser).toHaveBeenCalledWith({ data: { display_name: "Sam" } });
  });
});
