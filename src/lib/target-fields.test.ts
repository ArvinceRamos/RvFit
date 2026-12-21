import { describe, expect, it } from "vitest";
import { computeProfileTarget, type ProfileFormInput } from "./profile-save";
import { missingTargetFields } from "./target-fields";

const empty: ProfileFormInput = {
  method: "calculated", units: "metric", age: "", height: "", feet: "", inches: "", weight: "",
  sex: "", activity: "", goal: "", pace: "", targetKcal: "",
};
const full: ProfileFormInput = { ...empty, age: "30", height: "180", weight: "80", sex: "male", activity: "light", goal: "lose", pace: "gradual" };

describe("missingTargetFields", () => {
  it("names every missing answer of an empty calculator at once", () => {
    expect(Object.keys(missingTargetFields(empty)).sort()).toEqual(["activity", "age", "goal", "height", "sex", "weight"]);
    expect(Object.keys(missingTargetFields({ ...empty, units: "imperial" }))).toContain("feet");
  });

  it("asks how fast only for losing or gaining", () => {
    expect(missingTargetFields({ ...full, pace: "" })).toEqual({ pace: "Choose how fast." });
    expect(missingTargetFields({ ...full, goal: "maintain", pace: "" })).toEqual({});
  });

  it("counts text that is not a number as missing, and blank inches as 0", () => {
    expect(missingTargetFields({ ...full, age: "abc" })).toEqual({ age: "Enter your age." });
    expect(missingTargetFields({ ...full, units: "imperial", feet: "6" })).toEqual({});
    expect(missingTargetFields({ ...full, units: "imperial", feet: "6", inches: "x" })).toHaveProperty("inches");
  });

  it("needs only a target and a weight for an own target", () => {
    expect(Object.keys(missingTargetFields({ ...empty, method: "manual" })).sort()).toEqual(["targetKcal", "weight"]);
  });
});

describe("computeProfileTarget", () => {
  it("refuses a missing goal or pace instead of assuming one", () => {
    expect(computeProfileTarget({ ...full, goal: "" }, null)).toEqual({ ok: false, error: "Choose a goal." });
    expect(computeProfileTarget({ ...full, pace: "" }, null)).toEqual({ ok: false, error: "Choose how fast." });
    expect(computeProfileTarget({ ...full, goal: "maintain", pace: "" }, null).ok).toBe(true);
    expect(computeProfileTarget({ ...empty, method: "manual", weight: "80", targetKcal: "2000" }, null).ok).toBe(true);
  });
});
