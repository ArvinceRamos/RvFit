import type { ProfileFormInput } from "@/lib/profile-save";

// Which answers a target form still needs, for the calculator, "Enter my own target" and Me, on web and
// phone. The forms mark each one. Ranges (such as 18 or older) are still checked by the calculator.
export type TargetField = "targetKcal" | "age" | "height" | "feet" | "inches" | "weight" | "sex" | "activity" | "goal" | "pace";
export type MissingFields = Partial<Record<TargetField, string>>;

const notNumber = (text: string) => text.trim() === "" || !Number.isFinite(Number(text));

export function missingTargetFields(input: ProfileFormInput): MissingFields {
  const missing: MissingFields = {};
  if (notNumber(input.weight)) missing.weight = "Enter your current weight.";
  if (input.method === "manual") {
    if (notNumber(input.targetKcal)) missing.targetKcal = "Enter a calorie target.";
    return missing;
  }
  if (notNumber(input.age)) missing.age = "Enter your age.";
  if (input.units === "metric") {
    if (notNumber(input.height)) missing.height = "Enter your height.";
  } else {
    if (notNumber(input.feet)) missing.feet = "Enter your height in feet.";
    // Blank inches mean 0, as in "6 ft".
    if (input.inches.trim() !== "" && notNumber(input.inches)) missing.inches = "Enter inches as a number.";
  }
  if (!input.sex) missing.sex = "Choose Male or Female for the calorie formula.";
  if (!input.activity) missing.activity = "Choose an activity level.";
  if (!input.goal) missing.goal = "Choose a goal.";
  else if (input.goal !== "maintain" && !input.pace) missing.pace = "Choose how fast.";
  return missing;
}
