import { beforeEach, describe, expect, it, vi } from "vitest";
import { testClient } from "@/lib/service-test-client";

vi.mock("@/lib/log", () => ({ logError: vi.fn() }));

const { addActivity, deleteActivity, saveSleep, saveSteps } = await import("./activity-service");

const activityId = "55555555-5555-4555-8555-555555555555";
let db: ReturnType<typeof testClient>;

beforeEach(() => {
  db = testClient();
});

describe("activity service", () => {
  it("saveSteps sends only the steps, so the day's sleep is kept", async () => {
    expect(await saveSteps(db.context, "2026-11-04", "8000")).toEqual({ ok: true });
    const [row, options] = db.callsTo("daily_activity", "upsert")[0].args;
    expect(row).toMatchObject({ user_id: "user-1", on_date: "2026-11-04", steps: 8000 });
    expect(row).not.toHaveProperty("sleep_minutes");
    expect(options).toEqual({ onConflict: "user_id,on_date" });
  });

  it("saveSleep saves hours and minutes as minutes", async () => {
    expect(await saveSleep(db.context, "2026-11-04", "7", "30")).toEqual({ ok: true });
    expect(db.callsTo("daily_activity", "upsert")[0].args[0]).toMatchObject({ on_date: "2026-11-04", sleep_minutes: 450 });
  });

  it("addActivity refuses a key that is not in the config list", async () => {
    expect((await addActivity(db.context, "2026-11-04", "skydiving", "30")).ok).toBe(false);
    expect(db.client.from).not.toHaveBeenCalled();
  });

  it("deleteActivity limits the delete to the signed-in user's rows", async () => {
    db.onTable("activity_logs", { data: [{ id: activityId }], error: null });
    expect(await deleteActivity(db.context, activityId)).toEqual({ ok: true });
    expect(db.callsTo("activity_logs", "eq").map((call) => call.args)).toEqual([
      ["id", activityId],
      ["user_id", "user-1"],
    ]);
  });
});
