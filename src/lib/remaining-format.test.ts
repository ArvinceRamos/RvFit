import { describe, expect, it } from "vitest";
import { describeFiber, describeMacroLeft, describeRemaining, formatGrams, formatKcal, formatWeeklyRate, progressPercent, tickText } from "./remaining-format";

describe("formatKcal", () => {
  it("rounds to a whole number with a thousands comma", () => {
    expect(formatKcal(1250)).toBe("1,250 kcal");
    expect(formatKcal(2460.6)).toBe("2,461 kcal");
    expect(formatKcal(612.4)).toBe("612 kcal");
    expect(formatKcal(0)).toBe("0 kcal");
  });

  it("never shows -0", () => {
    expect(formatKcal(-0.4)).toBe("0 kcal");
  });
});

describe("formatGrams", () => {
  it("rounds to whole grams", () => {
    expect(formatGrams(42.6)).toBe("43 g");
    expect(formatGrams(42.4)).toBe("42 g");
    expect(formatGrams(1530)).toBe("1,530 g");
    expect(formatGrams(-0.2)).toBe("0 g");
  });
});

describe("describeRemaining", () => {
  it("shows what is left, a reached target, and what is over, in whole numbers", () => {
    expect(describeRemaining(109, "g")).toBe("109 g left");
    expect(describeRemaining(108.6, "g")).toBe("109 g left");
    expect(describeRemaining(2525.4, "kcal")).toBe("2,525 kcal left");
    expect(describeRemaining(0, "g")).toBe("Target reached");
    expect(describeRemaining(-12, "g")).toBe("12 g over target");
  });

  it("calls anything that rounds to 0 a reached target", () => {
    expect(describeRemaining(0.4, "g")).toBe("Target reached");
    expect(describeRemaining(-0.4, "kcal")).toBe("Target reached");
  });
});

describe("progressPercent", () => {
  it("is the share eaten", () => {
    expect(progressPercent(0, 2000)).toBe(0);
    expect(progressPercent(500, 2000)).toBe(25);
  });

  it("stops at 100 when over target", () => {
    expect(progressPercent(2500, 2000)).toBe(100);
  });

  it("is 0 for a missing or zero target and for bad numbers", () => {
    expect(progressPercent(100, 0)).toBe(0);
    expect(progressPercent(100, -5)).toBe(0);
    expect(progressPercent(Number.NaN, 100)).toBe(0);
    expect(progressPercent(-10, 100)).toBe(0);
  });
});

describe("describeMacroLeft", () => {
  it("says what is left, reached or over in whole grams", () => {
    expect(describeMacroLeft(35.4)).toBe("35 g left");
    expect(describeMacroLeft(-0.4)).toBe("Reached");
    expect(describeMacroLeft(-12)).toBe("12 g over");
  });
});

describe("describeFiber", () => {
  it("shows the total against the target when every food lists its fiber", () => {
    expect(describeFiber({ fiber_g: 20.6, fiber_incomplete: false }, 33)).toBe("21 g of 33 g");
  });

  it("says at least when a food lists none, and never more than is known", () => {
    expect(describeFiber({ fiber_g: 20.6, fiber_incomplete: true }, 33)).toBe("at least 20 g of 33 g");
  });
});

describe("formatWeeklyRate", () => {
  it("shows a signed rate to one decimal in kg or lb", () => {
    expect(formatWeeklyRate(-0.4545, "metric")).toBe("−0.5 kg a week");
    expect(formatWeeklyRate(0.0909, "metric")).toBe("+0.1 kg a week");
    expect(formatWeeklyRate(-0.4545, "imperial")).toBe("−1.0 lb a week");
  });

  it("shows no sign when the rate rounds to zero", () => {
    expect(formatWeeklyRate(0, "metric")).toBe("0.0 kg a week");
    expect(formatWeeklyRate(-0.04, "metric")).toBe("0.0 kg a week");
  });
});

describe("tickText", () => {
  it("says the protein a meal added and what is left today", () => {
    expect(tickText({ kcal: 550, protein_g: 32.4 }, 99, 109)).toBe("+32 g protein, 10 g to go");
    expect(tickText({ kcal: 550, protein_g: 32 }, 108.7, 109)).toBe("+32 g protein, target reached");
  });

  it("past the target it says the day's amount, with no praise and no warning", () => {
    expect(tickText({ kcal: 550, protein_g: 32 }, 141.6, 109)).toBe("+32 g protein, 142 g today");
  });

  it("says only what was added without a target or on a day that is over", () => {
    expect(tickText({ kcal: 550, protein_g: 32 }, 99, null)).toBe("+32 g protein");
    expect(tickText({ kcal: 550, protein_g: 32 }, 99, 0)).toBe("+32 g protein");
  });

  it("says the calories of a meal with no protein", () => {
    expect(tickText({ kcal: 1250, protein_g: 0.4 }, 40, 109)).toBe("+1,250 kcal");
  });
});
