import { beforeEach, describe, expect, it, vi } from "vitest";
import { testClient } from "@/lib/service-test-client";

vi.mock("@/lib/log", () => ({ logError: vi.fn() }));

const { deleteWorkoutLog, loadLastSessions, resetSwap, saveSwap, saveWorkoutLog, stalePlanErrors } = await import("./workouts-service");
const { planForLog } = await import("@/lib/workouts/log");
const { resolveTemplateByKey, swapOptions } = await import("@/lib/workouts/templates");

const logId = "22222222-3333-4444-8555-666666666666";
const templateKey = "full-body-abc.beginner.gym";
const day = planForLog(templateKey, [])!.days[0];
const slot = day.slots[0];
const preferences = { data: { experience: "beginner", equipment: "gym", training_days: 3 }, error: null };
let db: ReturnType<typeof testClient>;

beforeEach(() => {
  db = testClient();
});

describe("workouts service", () => {
  it("deleteWorkoutLog deletes the log by ID", async () => {
    db.onTable("workout_logs", { data: [{ id: logId }], error: null });
    expect(await deleteWorkoutLog(db.context, logId)).toEqual({ ok: true });
    expect(db.callsTo("workout_logs", "eq")[0].args).toEqual(["id", logId]);
  });

  it("saveSwap refuses a plan that no longer matches the training plan, in the caller's wording", async () => {
    db.onTable("user_exercise_swaps", { data: [], error: null });
    db.onTable("user_preferences", { data: { experience: "beginner", equipment: "home", training_days: 3 }, error: null });
    const other = swapOptions(resolveTemplateByKey(templateKey)!, slot.key)[0];
    const swap = { templateKey, slotKey: slot.key, exerciseKey: other.key };
    expect(await saveSwap(db.context, swap, stalePlanErrors.app)).toEqual({ ok: false, error: stalePlanErrors.app });
    expect(db.callsTo("user_exercise_swaps", "upsert")).toHaveLength(0);
  });

  it("resetSwap deletes only the signed-in user's swap for that slot", async () => {
    expect(await resetSwap(db.context, { templateKey, slotKey: slot.key })).toEqual({ ok: true });
    expect(db.callsTo("user_exercise_swaps", "eq").map((call) => call.args)).toEqual([
      ["user_id", "user-1"],
      ["template_key", templateKey],
      ["slot_key", slot.key],
    ]);
  });

  it("saveWorkoutLog refuses a date after tomorrow, using the caller's today", async () => {
    db.onTable("user_preferences", preferences);
    db.onTable("profiles", { data: { preferred_units: "metric" }, error: null });
    db.onTable("user_exercise_swaps", { data: [], error: null });
    const workout = {
      logId: null,
      templateKey,
      dayKey: day.key,
      date: "2026-11-06",
      units: "metric",
      entries: [{ slotKey: slot.key, exerciseKey: slot.exercise.key, sets: [{ amount: "10", weight: "" }] }],
    };
    expect(await saveWorkoutLog({ ...db.context, today: "2026-11-04" }, workout, stalePlanErrors.web)).toEqual({
      ok: false,
      error: "Workout date cannot be in the future.",
    });
    expect(db.rpcCalls).toHaveLength(0);
  });

  it("loadLastSessions returns each exercise's most recent earlier workout", async () => {
    const key = slot.exercise.key;
    db.onTable("workout_logs", {
      data: [{ performed_on: "2026-11-02", workout_log_sets: [{ exercise_key: key, set_number: 1, reps: 8, seconds: null, weight_kg: 20 }] }],
      error: null,
    });
    const result = await loadLastSessions(db.context, "2026-11-04", [key, key]);
    expect(result.ok && Object.keys(result.sessions)).toEqual([key]);
    expect(db.callsTo("workout_logs", "lt")[0].args).toEqual(["performed_on", "2026-11-04"]);
    expect(result.ok && result.stuck).toEqual([]);
  });

  it("loadLastSessions names an exercise with no gain in three sessions, and drops it after a gain", async () => {
    const session = (performed_on: string, reps: number) => ({ performed_on, workout_log_sets: [{ exercise_key: "leg-press", set_number: 1, reps, seconds: null, weight_kg: "50.00" }] });
    const four = ["2026-11-10", "2026-11-07", "2026-11-04", "2026-11-01"].map((date) => session(date, 8));
    db.onTable("workout_logs", { data: four, error: null }, { data: [session("2026-11-12", 9), ...four], error: null });
    expect(await loadLastSessions(db.context, "2026-11-13", ["leg-press"])).toMatchObject({ ok: true, stuck: ["leg-press"] });
    expect(await loadLastSessions(db.context, "2026-11-13", ["leg-press"])).toMatchObject({ ok: true, stuck: [] });
  });
});
