import { describe, expect, it, vi } from "vitest";
import { testClient } from "@/lib/service-test-client";

vi.mock("@/lib/log", () => ({ logError: vi.fn() }));

const { acceptCheckIn, checkInChangedErrors } = await import("./check-in-service");

describe("check-in service", () => {
  it("acceptCheckIn saves nothing when there is no suggestion any more, in the caller's wording", async () => {
    const db = testClient();
    db.onTable("calorie_targets", { data: [], error: null });
    expect(await acceptCheckIn({ ...db.context, today: "2026-12-22" }, 2100, checkInChangedErrors.app)).toEqual({ ok: false, error: checkInChangedErrors.app });
    expect(db.rpcCalls).toHaveLength(0);
  });
});
