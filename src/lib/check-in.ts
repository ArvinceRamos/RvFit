import { bodyMassIndex } from "@/lib/calc/calculate";
import { calculationConfig, type FormulaBranch } from "@/lib/calc/config";

// Target check-in: compares the weight trend with the pace the user chose and, when they clearly
// differ, suggests a small calorie change. It is advice only. It never changes a target, never
// suggests going below the calorie floor, and says nothing until there is enough data. The trend is a
// straight-line fit over the latest weigh-ins, and it holds instead of suggesting when the weigh-ins are too noisy.
// Values live in calculationConfig.check_in and are placeholders pending qualified review.

export type CheckInGoal = "lose" | "maintain" | "gain";
export type CheckInPace = "gradual" | "steady";

export type CheckInInput = {
  /** The current target. */
  targetKcal: number;
  /** When the current target was saved. Only weigh-ins after this count. */
  targetSetAt: number;
  /** Goal and pace from the latest calculated target (a manual target keeps the earlier goal). */
  goal: CheckInGoal | null;
  pace: CheckInPace | null;
  /** True when the current target is at the formula floor. */
  floorApplied: boolean;
  /** Formula branch for the floor; null uses the lowest floor. */
  branch: FormulaBranch | null;
  weighIns: readonly { time: number; kg: number }[];
  now: number;
  /** Saved height. With the latest weigh-in it checks the underweight guard for a Lose goal. Null skips the check. */
  heightCm?: number | null;
  /** Days in the last log_window_days (before today) with an eaten meal. */
  loggedDays: number;
};

// windowDays: how many days of weigh-ins the trend uses.
type Trend = { observedKgPerWeek: number; expectedKgPerWeek: number; windowDays: number };

export type CheckIn =
  | { status: "no_goal" }
  | { status: "not_enough_data"; availableFrom: number | null; weighInDays: number; spanDays: number }
  // The trend is off the pace, but the weigh-ins vary too much to be sure, so no change is suggested yet.
  | ({ status: "holding" } & Trend)
  | ({ status: "on_track" } & Trend)
  | ({ status: "adjust"; changeKcal: number; suggestedKcal: number } & Trend)
  | ({ status: "at_floor"; floorKcal: number } & Trend)
  // Less food would be suggested, but too few days are logged to blame the target.
  | ({ status: "log_first"; loggedDays: number } & Trend)
  // Goal is Lose but the latest weigh-in gives a BMI under the guard: never suggest eating less (PLAN.md AU-50).
  | ({ status: "underweight" } & Trend);

const rules = calculationConfig.check_in;
const dayMs = 24 * 60 * 60 * 1000;

/** How many days of weigh-ins a check-in reads. Pages load this much history. */
export const checkInHistoryDays = rules.long_window_days;

/** True when the check-in has a result to show: not waiting for data and not without a goal. */
export function checkInReady(checkIn: CheckIn): boolean {
  return checkIn.status !== "no_goal" && checkIn.status !== "not_enough_data";
}

/** The weekly change the chosen pace aims for, in kg (negative = loss). A rough estimate. */
export function expectedKgPerWeek(goal: CheckInGoal, pace: CheckInPace | null): number {
  const { loss_paces_kcal, gain_paces_kcal } = calculationConfig.goal_adjustments;
  if (goal === "maintain" || !pace) return 0;
  const dailyKcal = goal === "lose" ? -loss_paces_kcal[pace] : gain_paces_kcal[pace];
  return (dailyKcal * 7) / rules.kcal_per_kg;
}

// The latest weigh-in (up to now) with the saved height, rounded like the calculator's guard.
function lossBlockedByLatestWeight(input: CheckInInput): boolean {
  if (!input.heightCm || input.heightCm <= 0) return false;
  const latest = input.weighIns
    .filter((point) => Number.isFinite(point.time) && Number.isFinite(point.kg) && point.kg > 0 && point.time <= input.now)
    .reduce<{ time: number; kg: number } | null>((best, point) => (!best || point.time > best.time ? point : best), null);
  if (!latest) return false;
  const bmi = Math.round(bodyMassIndex(input.heightCm, latest.kg) * 100) / 100;
  return bmi < calculationConfig.underweight_guard.min_bmi_for_loss;
}

function floorFor(branch: FormulaBranch | null): number {
  const floors = calculationConfig.formula_branch_floors_kcal;
  return branch ? floors[branch] : Math.min(...Object.values(floors));
}

// Straight-line fit of weight over time, in kg a week, with its standard error. Needs 3+ points at 2+ times.
export function trendSlope(points: readonly { time: number; kg: number }[]): { kgPerWeek: number; standardError: number } {
  const weekMs = 7 * dayMs;
  const n = points.length;
  const meanTime = points.reduce((sum, p) => sum + p.time, 0) / n;
  const meanKg = points.reduce((sum, p) => sum + p.kg, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of points) {
    const x = (p.time - meanTime) / weekMs;
    sxx += x * x;
    sxy += x * (p.kg - meanKg);
  }
  const slope = sxy / sxx;
  let residuals = 0;
  for (const p of points) {
    const fitted = meanKg + slope * ((p.time - meanTime) / weekMs);
    residuals += (p.kg - fitted) ** 2;
  }
  return { kgPerWeek: slope, standardError: Math.sqrt(residuals / (n - 2) / sxx) };
}

/** For log_first: log food before eating less. */
export function logFirstMessage(loggedDays: number): string {
  return `Your weight is not moving as planned, but only ${loggedDays} of the last ${rules.log_window_days} days have a meal ticked as eaten. Log what you eat for two weeks first. Then RvFit can tell whether your target is the problem.`;
}

/** The link words to the target form: on Change target the form is just below the card; elsewhere it is in Me. */
export function editTargetWords(what: "target" | "goal", formBelow: boolean): string {
  return `Change your ${what} ${formBelow ? "below" : "in Me"}`;
}

/** For at_floor: never less than the minimum. */
export function atFloorMessage(floorKcal: number): string {
  return `Your target is already at the minimum of ${floorKcal.toLocaleString("en-US")} kcal, so RvFit will not suggest eating less. A little more daily activity can help, or talk to a doctor or dietitian.`;
}

/** The suggestion as one question, for Today. "Steady" is only said when the weight has hardly moved. */
export function plainSuggestion(checkIn: Extract<CheckIn, { status: "adjust" }>): string {
  const { observedKgPerWeek: observed, expectedKgPerWeek: expected, windowDays, suggestedKcal } = checkIn;
  const steady = expected !== 0 && Math.abs(observed / expected) < rules.min_pace_fraction;
  const why = steady ? `Your weight has been steady for ${Math.round(windowDays / 7)} weeks.` : adjustReason(checkIn);
  return `${why} Want to try ${suggestedKcal.toLocaleString("en-US")} kcal?`;
}

/** How the weight is off the plan, in one sentence. less: the plan would need less food, not more. */
export function offPlanReason(expected: number, less: boolean): string {
  if (expected < 0) return less ? "Your weight is not going down as planned." : "Your weight is going down faster than planned.";
  if (expected > 0) return less ? "Your weight is going up faster than planned." : "Your weight is not going up as planned.";
  return less ? "Your weight is going up." : "Your weight is going down.";
}

/** Why a change is suggested, in plain words. */
export function adjustReason({ expectedKgPerWeek: expected, changeKcal }: { expectedKgPerWeek: number; changeKcal: number }): string {
  const less = changeKcal < 0;
  const tooFast = less ? expected > 0 : expected < 0;
  const aim = expected === 0 ? "hold it steady" : tooFast ? "slow it to a steadier pace" : "get it moving";
  return `${offPlanReason(expected, less)} A little ${less ? "less" : "more"} food should ${aim}.`;
}

export function targetCheckIn(input: CheckInInput): CheckIn {
  const recent = checkInOver(input, rules.window_days);
  // Daily swings can hide a small change, such as slow gain. A longer look makes the trend clearer.
  return recent.status === "holding" ? checkInOver(input, rules.long_window_days) : recent;
}

// The weigh-ins from a moment up to now, how many days they cover, and whether that is enough for a trend.
function usableWeighIns({ weighIns, now }: Pick<CheckInInput, "weighIns" | "now">, from: number) {
  const points = weighIns.filter((point) => Number.isFinite(point.time) && Number.isFinite(point.kg) && point.time >= from && point.time <= now);
  // Days count from now, so several weigh-ins on one day count once.
  const weighInDays = new Set(points.map((point) => Math.floor((now - point.time) / dayMs))).size;
  const times = points.map((point) => point.time);
  const spanDays = points.length > 0 ? (Math.max(...times) - Math.min(...times)) / dayMs : 0;
  return { points, weighInDays, spanDays, enough: weighInDays >= rules.min_weigh_in_days && spanDays >= rules.min_span_days };
}

export type PlainTrend =
  | { status: "not_enough_data"; weighInDays: number; spanDays: number }
  // clear: the change stands out from the usual ups and downs of the weigh-ins.
  | { status: "ok"; kgPerWeek: number; clear: boolean };

/** The weight trend on its own, for someone without a goal to compare with. The same window, minimums and noise rule as the check-in. */
export function plainTrend(weighIns: CheckInInput["weighIns"], now: number): PlainTrend {
  const { points, weighInDays, spanDays, enough } = usableWeighIns({ weighIns, now }, now - rules.window_days * dayMs);
  if (!enough) return { status: "not_enough_data", weighInDays, spanDays: Math.floor(spanDays) };
  const fit = trendSlope(points);
  return { status: "ok", kgPerWeek: fit.kgPerWeek, clear: Math.abs(fit.kgPerWeek) >= rules.clear_trend_std_errors * fit.standardError };
}

function checkInOver(input: CheckInInput, maxDays: number): CheckIn {
  if (!input.goal) return { status: "no_goal" };

  // Skip the first days after a new target, then read the latest window.
  const usableFrom = Math.max(input.targetSetAt + rules.settle_days * dayMs, input.now - maxDays * dayMs);
  const { points, weighInDays, spanDays, enough } = usableWeighIns(input, usableFrom);

  if (!enough) {
    const earliest = input.targetSetAt + (rules.settle_days + rules.min_span_days) * dayMs;
    return {
      status: "not_enough_data",
      availableFrom: earliest > input.now ? earliest : null,
      weighInDays,
      spanDays: Math.floor(spanDays),
    };
  }

  const fit = trendSlope(points);
  const observed = fit.kgPerWeek;
  const expected = expectedKgPerWeek(input.goal, input.pace);
  const trend: Trend = { observedKgPerWeek: observed, expectedKgPerWeek: expected, windowDays: Math.round((input.now - usableFrom) / dayMs) };
  if (input.goal === "lose" && lossBlockedByLatestWeight(input)) {
    return { status: "underweight", ...trend };
  }
  const difference = observed - expected;
  // The tolerance is wider than the slow gain pace, so hardly moving must not pass as on track.
  const plateau = expected !== 0 && observed / expected < rules.min_pace_fraction;
  if (!plateau && Math.abs(difference) <= rules.on_track_tolerance_kg_per_week) {
    return { status: "on_track", ...trend };
  }
  // Off the pace, but within the noise of the weigh-ins: wait for a clearer trend.
  if (Math.abs(difference) < rules.clear_trend_std_errors * fit.standardError) {
    return { status: "holding", ...trend };
  }

  // Gaining faster (or losing slower) than planned means eating a little less, and the other way round.
  const { min, max, step } = rules.change_kcal;
  const raw = (-difference * rules.kcal_per_kg) / 7;
  const size = Math.min(max, Math.max(min, Math.round(Math.abs(raw) / step) * step));
  let changeKcal = Math.sign(raw) * size;

  const floor = floorFor(input.branch);
  if (changeKcal < 0) {
    if (input.floorApplied || input.targetKcal <= floor) {
      return { status: "at_floor", ...trend, floorKcal: floor };
    }
    if (input.loggedDays < rules.log_min_days) return { status: "log_first", ...trend, loggedDays: input.loggedDays };
    changeKcal = Math.max(changeKcal, floor - input.targetKcal);
  }
  // A round number is easier to aim for; the floor still wins over rounding.
  const suggestedKcal = Math.max(Math.round((input.targetKcal + changeKcal) / step) * step, changeKcal < 0 ? floor : 0);
  return {
    status: "adjust",
    ...trend,
    changeKcal: suggestedKcal - input.targetKcal,
    suggestedKcal,
  };
}
