// Accepting the weekly check-in, shared by the website (src/app/profile/actions.ts) and the phone app
// (mobile/src/services/profile.ts). Each caller checks who is signed in first.
import { loadCheckInData } from "@/lib/check-in-data";
import { buildCheckInTarget } from "@/lib/check-in-save";
import { logError } from "@/lib/log";
import type { DatedServiceContext } from "@/lib/service-context";

export const checkInSignInError = "You must be signed in to save a target.";

/** When the suggestion on screen is out of date. Each side says how to get a fresh one. */
export const checkInChangedErrors = {
  web: "This suggestion has changed. Reload the page to see the latest check-in.",
  app: "This suggestion has changed. Pull down to refresh and see the latest check-in.",
} as const;

export type AcceptCheckInResult = { ok: true; kcal: number } | { ok: false; error: string };

// Saves the check-in suggestion as a new target row that keeps the goal, pace and macro split.
// The suggestion is worked out again here from saved data; the screen only says which number it showed,
// so a stale screen cannot save a number the check-in no longer suggests.
export async function acceptCheckIn({ supabase, today }: DatedServiceContext, shownKcal: unknown, changedError: string): Promise<AcceptCheckInResult> {
  if (typeof shownKcal !== "number" || !Number.isInteger(shownKcal)) return { ok: false, error: "This suggestion is not valid." };

  const data = await loadCheckInData(supabase, Date.now(), today);
  if (data === "error") {
    logError("profile.loadCheckIn", null);
    return { ok: false, error: "Your target could not be saved. Please try again." };
  }
  if (!data || data.checkIn.status !== "adjust" || data.checkIn.suggestedKcal !== shownKcal || !data.goal) {
    return { ok: false, error: changedError };
  }

  const built = buildCheckInTarget({
    fromKcal: data.current.kcal,
    toKcal: data.checkIn.suggestedKcal,
    macros: data.current.macros,
    goal: data.goal,
    pace: data.pace,
    branch: data.branch,
    observedKgPerWeek: data.checkIn.observedKgPerWeek,
    expectedKgPerWeek: data.checkIn.expectedKgPerWeek,
  });
  if (!built.ok) return built;

  // Targets are append-only: this inserts a new current row and changes no earlier one.
  const { error } = await supabase.rpc("save_profile_and_target", {
    p_profile: { preferred_units: data.units },
    p_target: built.data,
    p_body_log: null,
  });
  if (error) {
    logError("profile.acceptCheckIn", error);
    return { ok: false, error: "Your target could not be saved. Please try again." };
  }
  return { ok: true, kcal: built.data.target_kcal };
}
