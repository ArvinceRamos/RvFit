import { calculationConfig } from "@/lib/calc/config";
import { offPlanReason, plainTrend, type CheckIn } from "@/lib/check-in";
import type { ChartPoint } from "@/lib/progress-data";
import { formatWeeklyRate } from "@/lib/remaining-format";
import type { PreferredUnits } from "@/lib/weigh-in";

// The one sentence at the top of Progress that answers "is it working?", on web and phone. With a goal it
// repeats the target check-in's own result, so the two can never disagree. Without a goal it only says what
// the weight did, because there is nothing to compare with.

export type ProgressAnswer = { text: string; detail: string | null };

const rules = calculationConfig.check_in;

// "going down about 0.5 kg a week". The words carry the direction, so the number has no sign.
function moving(kgPerWeek: number, units: PreferredUnits): string {
  const rate = formatWeeklyRate(Math.abs(kgPerWeek), units);
  const amount = rate.startsWith("+") ? `about ${rate.slice(1)}` : `less than ${rate.replace("0.0", "0.1")}`;
  return `going ${kgPerWeek < 0 ? "down" : "up"} ${amount}`;
}

function daysSoFar(weighInDays: number, spanDays: number): string {
  const days = (count: number) => `${count} ${count === 1 ? "day" : "days"}`;
  return weighInDays === 0 ? "You have none in that time yet." : `So far you have ${days(weighInDays)} with a weigh-in, over ${days(spanDays)}.`;
}

const needed = `Weigh in on at least ${rules.min_weigh_in_days} different days, spread over at least ${rules.min_span_days} days.`;

// chart: the weigh-ins of the last 30 days (null when they could not be loaded). They cover the check-in's window.
function withoutGoal(chart: readonly ChartPoint[] | null, units: PreferredUnits, now: number, note: string): ProgressAnswer {
  if (!chart) return { text: "Your weight trend could not be loaded.", detail: null };
  const trend = plainTrend(chart.map((row) => ({ time: new Date(row.logged_at).getTime(), kg: row.weight_kg })), now);
  if (trend.status === "not_enough_data") {
    return { text: "There are not enough weigh-ins yet to show a trend.", detail: `${needed} ${daysSoFar(trend.weighInDays, trend.spanDays)}` };
  }
  const text = trend.clear && trend.kgPerWeek !== 0
    ? `Your weight is ${moving(trend.kgPerWeek, units)}.`
    : `Your weight shows no clear change over the last ${rules.window_days / 7} weeks.`;
  return { text, detail: note };
}

export function progressAnswer({ checkIn, chart, units, now, timeZone }: {
  /** Null without a saved target; "error" when it could not be read. */
  checkIn: CheckIn | null | "error";
  chart: readonly ChartPoint[] | null;
  units: PreferredUnits;
  now: number;
  /** For the date of the earliest answer. The device's own zone when left out. */
  timeZone?: string;
}): ProgressAnswer {
  if (checkIn === "error") {
    return withoutGoal(chart, units, now, "Your check-in could not be loaded, so this is not compared with your plan.");
  }
  if (checkIn === null || checkIn.status === "no_goal") {
    return withoutGoal(chart, units, now, "You have no goal set, so this only says what changed.");
  }
  switch (checkIn.status) {
    case "not_enough_data": {
      const from = checkIn.availableFrom === null ? null : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone }).format(new Date(checkIn.availableFrom));
      return {
        text: "It is too soon to tell if your plan is working.",
        detail: from
          ? `${needed} The first ${rules.settle_days} days after a new target do not count, so the earliest answer is ${from}.`
          : `${needed} ${daysSoFar(checkIn.weighInDays, checkIn.spanDays)}`,
      };
    }
    case "on_track":
      return {
        text: checkIn.expectedKgPerWeek === 0
          ? "Your weight is holding steady, close to your plan."
          : `Your weight is ${moving(checkIn.observedKgPerWeek, units)}, close to your plan.`,
        detail: null,
      };
    case "holding":
      return {
        text: "It is too soon to tell, because your weigh-ins move around a lot.",
        detail: "Keep your target and keep weighing in. More weigh-ins make the trend clearer.",
      };
    case "underweight":
      // Only what happened: the check-in card holds the advice, and this must not read as praise.
      return { text: `Your weight is ${moving(checkIn.observedKgPerWeek, units)}.`, detail: "Read your check-in before you go on." };
    case "adjust":
      return { text: offPlanReason(checkIn.expectedKgPerWeek, checkIn.changeKcal < 0), detail: null };
    case "at_floor":
    case "log_first":
      return { text: offPlanReason(checkIn.expectedKgPerWeek, true), detail: null };
  }
}
