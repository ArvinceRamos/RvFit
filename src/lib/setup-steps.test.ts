import { describe, expect, it } from "vitest";
import { isFirstVisit, setupSteps } from "./setup-steps";

const none = { hasTarget: false, hasTrainingPlan: false, hasMeal: false, hasWeighIn: false };

describe("setupSteps", () => {
  it("lists target, training plan, meal, and weigh-in in order", () => {
    expect(setupSteps(none).map((step) => step.key)).toEqual(["hasTarget", "hasTrainingPlan", "hasMeal", "hasWeighIn"]);
    expect(setupSteps(none).every((step) => !step.done)).toBe(true);
  });

  it("marks only steps backed by saved data as done", () => {
    const steps = setupSteps({ ...none, hasTarget: true, hasWeighIn: true });
    expect(steps.filter((step) => step.done).map((step) => step.key)).toEqual(["hasTarget", "hasWeighIn"]);
  });

  it("is a first visit until a target and a training plan exist, unless meals are already logged", () => {
    expect(isFirstVisit(none)).toBe(true);
    expect(isFirstVisit({ ...none, hasTarget: true, hasWeighIn: true })).toBe(true);
    expect(isFirstVisit({ ...none, hasTrainingPlan: true })).toBe(true);
    expect(isFirstVisit({ ...none, hasTarget: true, hasTrainingPlan: true })).toBe(false);
    expect(isFirstVisit({ ...none, hasMeal: true })).toBe(false);
  });
});
