import { formatKcal } from "@/lib/remaining-format";
import type { WeekDay } from "@/lib/week-data";

// The words of one slim row on the Week page, on web and phone. Null means the row leaves that part out.
export type WeekRow = {
  // What was eaten, or what is planned on a later day.
  food: string | null;
  // The plan's suggestion, from today on. An earlier day only shows what was logged: a missed day is just quiet.
  suggestion: string | null;
  // Shown when the row would be empty.
  empty: string | null;
};

const number = (value: number) => Math.round(value).toLocaleString("en-US");

function foodText(day: WeekDay, today: string): string | null {
  if (day.meal_count === 0) return null;
  // A later day can only hold planned meals, which are not eaten yet.
  if (day.date > today) return `${formatKcal(day.planned_kcal)} planned`;
  const eaten = day.target_kcal === null ? formatKcal(day.totals.kcal) : `${number(day.totals.kcal)} of ${formatKcal(day.target_kcal)}`;
  return day.planned_kcal > 0 ? `${eaten} · +${number(day.planned_kcal)} planned` : eaten;
}

export function weekRow(day: WeekDay, today: string): WeekRow {
  const food = foodText(day, today);
  const suggestion = day.date < today || day.workouts.length > 0 || !day.suggested
    ? null
    : day.suggested.kind === "rest" ? "Rest day" : day.suggested.name;
  const empty = food || suggestion || day.workouts.length > 0 ? null : day.date > today ? "Nothing planned" : "Nothing logged";
  return { food, suggestion, empty };
}
