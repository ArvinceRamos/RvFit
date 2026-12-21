import { atFloorMessage, logFirstMessage, plainSuggestion, type CheckIn } from "@/lib/check-in";
import { UNDERWEIGHT_LOSS_MESSAGE } from "@/lib/calc/calculate";
import { setupSteps, type SetupFlags, type SetupStep } from "@/lib/setup-steps";

// The "Next step" slot on Today, on web and phone. It shows one thing at a time, or nothing.
// key names the step for "Not now" (src/lib/not-now.ts), so a new suggestion shows again.
export type NextStep =
  | { kind: "setup"; key: string; step: SetupStep }
  | { kind: "try"; key: string; message: string; suggestedKcal: number }
  | { kind: "notice"; key: string; message: string };

/** What could be next, most useful first. A check-in shows here only when it needs an answer or action. */
export function nextSteps(setup: SetupFlags, checkIn: CheckIn | null): NextStep[] {
  // The first meal is left out: Add food is already the main button on the page.
  const steps: NextStep[] = setupSteps(setup)
    .filter((step) => !step.done && step.key !== "hasMeal")
    .map((step) => ({ kind: "setup", key: step.key, step }));
  if (checkIn?.status === "adjust") {
    steps.push({ kind: "try", key: `try-${checkIn.suggestedKcal}`, message: plainSuggestion(checkIn), suggestedKcal: checkIn.suggestedKcal });
  } else if (checkIn?.status === "log_first") {
    steps.push({ kind: "notice", key: checkIn.status, message: logFirstMessage(checkIn.loggedDays) });
  } else if (checkIn?.status === "underweight") {
    steps.push({ kind: "notice", key: checkIn.status, message: UNDERWEIGHT_LOSS_MESSAGE });
  } else if (checkIn?.status === "at_floor") {
    steps.push({ kind: "notice", key: checkIn.status, message: atFloorMessage(checkIn.floorKcal) });
  }
  return steps;
}

/** The first step that was not put off with "Not now". hidden is null until the device's storage is read. */
export function shownStep(steps: readonly NextStep[], hidden: readonly string[] | null): NextStep | null {
  return hidden ? steps.find((step) => !hidden.includes(step.key)) ?? null : null;
}
