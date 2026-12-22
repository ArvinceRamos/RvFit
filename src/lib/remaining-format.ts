import { calculationConfig } from "@/lib/calc/config";

// One kcal format everywhere: whole numbers with a thousands comma, like 1,250 kcal.
export function formatKcal(value: number): string {
  return `${wholeNumber(value)} kcal`;
}

// Totals, targets and remainders use whole grams. Per-100 g food facts keep their decimal.
export function formatGrams(value: number): string {
  return `${wholeNumber(value)} g`;
}

// "|| 0" turns a rounded -0 into 0, so -0.4 never shows as "-0".
function wholeNumber(value: number): string {
  return (Math.round(value) || 0).toLocaleString("en-US");
}

// Negative remainders stay visible as over target. Whole numbers, so anything that rounds to 0 is "Target reached".
export function describeRemaining(value: number, unit: string): string {
  const rounded = Math.round(value);
  const shown = Math.abs(rounded).toLocaleString("en-US");
  if (rounded > 0) return `${shown} ${unit} left`;
  if (rounded === 0) return "Target reached";
  return `${shown} ${unit} over target`;
}

// The same for a macro in a narrow column, where the heading already names the target.
export function describeMacroLeft(grams: number): string {
  const rounded = Math.round(grams) || 0;
  if (rounded === 0) return "Reached";
  return `${formatGrams(Math.abs(rounded))} ${rounded > 0 ? "left" : "over"}`;
}

// A day's fiber against its target. When a food lists no fiber the real total is this or more, so it says "at least",
// and it is rounded down to keep that true.
export function describeFiber(totals: { fiber_g: number; fiber_incomplete: boolean }, goal: number): string {
  const eaten = totals.fiber_incomplete ? `at least ${formatGrams(Math.floor(totals.fiber_g))}` : formatGrams(totals.fiber_g);
  return `${eaten} of ${formatGrams(goal)}`;
}

/**
 * What ticking a meal did: "+32 g protein, 10 g to go". dayProtein is the day's eaten protein with this meal in it.
 * goal is null without a target, and for a day that is over: then there is nothing "to go". Past the target it says the
 * day's amount, with no praise and no warning. A meal with no protein says its calories.
 */
export function tickText(meal: { kcal: number; protein_g: number }, dayProtein: number, goal: number | null): string {
  if (Math.round(meal.protein_g) <= 0) return `+${formatKcal(meal.kcal)}`;
  const added = `+${formatGrams(meal.protein_g)} protein`;
  if (goal === null || goal <= 0) return added;
  const left = Math.round(goal - dayProtein);
  if (left > 0) return `${added}, ${formatGrams(left)} to go`;
  return left === 0 ? `${added}, target reached` : `${added}, ${formatGrams(dayProtein)} today`;
}

// How full a progress bar is, from 0 to 100. A target of 0 or less shows an empty bar.
export function progressPercent(eaten: number, target: number): number {
  if (!Number.isFinite(eaten) || !Number.isFinite(target) || target <= 0) return 0;
  return Math.min(100, Math.max(0, (eaten / target) * 100));
}

// A weekly weight change in the user's units, to one decimal, like "−0.5 kg a week". Rounds to 0 without a sign.
export function formatWeeklyRate(kgPerWeek: number, units: "metric" | "imperial"): string {
  const value = units === "metric" ? kgPerWeek : kgPerWeek / calculationConfig.unit_conversions.pounds_to_kilograms;
  const rounded = Math.round(value * 10) / 10 || 0;
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  return `${sign}${Math.abs(rounded).toFixed(1)} ${units === "metric" ? "kg" : "lb"} a week`;
}
