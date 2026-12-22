// The strength list on Progress and the tip for a stuck lift. Both are worked out from the saved workout logs each
// time, so an edited or deleted log is picked up at once and nothing extra is stored. Weights stay in kg.
import { calculationConfig } from "@/lib/calc/config";
import type { PreferredUnits } from "@/lib/weigh-in";
import { daysBetween } from "@/lib/week";
import { getExercise, isDumbbellExercise } from "./exercises";
import { formatWeight, weightUnit } from "./log";
import type { EarlierLog } from "./progression";
import type { Measure } from "./types";

const limits = calculationConfig.workouts.strength;

/** amount: reps, or seconds for a hold. weightKg: null when the exercise takes no weight, or none was saved. */
export type StrengthSet = { amount: number; weightKg: number | null };
/** One date of one exercise. The sets run from best to worst. */
export type StrengthSession = { performedOn: string; sets: StrengthSet[] };

/**
 * Which set is better: the heavier one, and at the same weight the one with more reps (or seconds). Positive when a is.
 * A tiny difference, as left by changing kg to lb, is the same weight.
 */
export function compareSets(a: StrengthSet, b: StrengthSet): number {
  const weight = (a.weightKg ?? 0) - (b.weightKg ?? 0);
  return Math.abs(weight) < limits.same_weight_kg ? a.amount - b.amount : weight;
}

// Set for set, best sets first. With nothing between them, more sets is better.
function compareSessions(a: StrengthSet[], b: StrengthSet[]): number {
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    const difference = compareSets(a[index], b[index]);
    if (difference !== 0) return difference;
  }
  return a.length - b.length;
}

/**
 * Each exercise's sessions, oldest first. Two workouts on one date are one session: the better of the two.
 * A blank weight is unknown, not 0, so sets without one are left out when other sets that day have a weight.
 */
export function sessionsByExercise(logs: readonly EarlierLog[]): Map<string, StrengthSession[]> {
  const byKey = new Map<string, Map<string, StrengthSet[]>>();
  for (const log of logs) {
    const inLog = new Map<string, StrengthSet[]>();
    for (const row of log.workout_log_sets) {
      const loaded = getExercise(row.exercise_key)?.loaded ?? true;
      const set = { amount: row.reps ?? row.seconds ?? 0, weightKg: !loaded || row.weight_kg === null ? null : Number(row.weight_kg) };
      inLog.set(row.exercise_key, [...(inLog.get(row.exercise_key) ?? []), set]);
    }
    for (const [key, all] of inLog) {
      const weighted = all.filter((set) => set.weightKg !== null);
      const sets = (weighted.length > 0 ? weighted : all).sort((a, b) => compareSets(b, a));
      const dates = byKey.get(key) ?? new Map<string, StrengthSet[]>();
      const other = dates.get(log.performed_on);
      if (!other || compareSessions(sets, other) > 0) dates.set(log.performed_on, sets);
      byKey.set(key, dates);
    }
  }
  return new Map(
    [...byKey].map(([key, dates]) => [
      key,
      [...dates].map(([performedOn, sets]) => ({ performedOn, sets })).sort((a, b) => a.performedOn.localeCompare(b.performedOn)),
    ]),
  );
}

const hasWeight = (session: StrengthSession) => session.sets[0].weightKg !== null;
const totalAmount = (session: StrengthSession) => session.sets.reduce((sum, set) => sum + set.amount, 0);

// These sessions say nothing about being stuck, so the count starts again from them: a long break, a weight saved
// on only one of the two, and an easier session (fewer sets, a lighter set, or clearly fewer reps in total).
// A heavier weight at fewer reps lands here or counts as a gain. Either way the count is back to none.
function startsAgain(before: StrengthSession, after: StrengthSession): boolean {
  if (daysBetween(before.performedOn, after.performedOn) > limits.break_days) return true;
  if (hasWeight(before) !== hasWeight(after)) return true;
  if (after.sets.length < before.sets.length) return true;
  const lighter = before.sets.some((set, index) => (set.weightKg ?? 0) - (after.sets[index].weightKg ?? 0) >= limits.same_weight_kg);
  return lighter || totalAmount(after) <= totalAmount(before) * limits.easier_fraction;
}

/**
 * True when the last stuck_sessions sessions in a row brought no gain. A gain is any set that beats the best set so far
 * in the same place (best with best, second with second), or an extra set. The first session is only a starting point.
 * sessions: one exercise, oldest first. on: the date of the workout being logged.
 */
export function isStuck(sessions: readonly StrengthSession[], loaded: boolean, on: string): boolean {
  const latest = sessions.at(-1);
  if (!latest || daysBetween(latest.performedOn, on) > limits.break_days) return false;
  // Without the weight nobody can tell: it may have gone up.
  if (loaded && !hasWeight(latest)) return false;

  let best: StrengthSet[] = [];
  let withoutGain = 0;
  sessions.forEach((session, index) => {
    if (index === 0 || startsAgain(sessions[index - 1], session)) {
      best = session.sets;
      withoutGain = 0;
      return;
    }
    const gained = session.sets.some((set, place) => !best[place] || compareSets(set, best[place]) > 0);
    best = session.sets.map((set, place) => (best[place] && compareSets(best[place], set) > 0 ? best[place] : set));
    withoutGain = gained ? 0 : withoutGain + 1;
  });
  return withoutGain >= limits.stuck_sessions;
}

/** One optional suggestion for a stuck lift. It never changes a plan or a log. Placeholder wording pending qualified review. */
export function stuckTip(choice: { measure: Measure; loaded: boolean }): string {
  const easier = choice.loaded ? "drop the weight a little" : choice.measure === "seconds" ? "hold for a shorter time" : "stop each set a few reps sooner";
  return `No gain in your last ${limits.stuck_sessions} sessions. That is normal. Optional: rest longer between sets, ${easier} and build back up, or pick another exercise.`;
}

export type StrengthEntry = {
  key: string;
  name: string;
  measure: Measure;
  /** Takes a weight, so a set without one says so. */
  loaded: boolean;
  /** Weight is per dumbbell. */
  perDumbbell: boolean;
  /** The best set of the first and of the latest session. first is null until there are two sessions to compare. */
  first: { performedOn: string; set: StrengthSet } | null;
  latest: { performedOn: string; set: StrengthSet };
};

/**
 * One row per exercise, the most recently done first. A weight is only compared with a weight: the first session is
 * the first one like the latest, with or without a saved weight.
 */
export function strengthEntries(logs: readonly EarlierLog[]): StrengthEntry[] {
  const entries: StrengthEntry[] = [];
  for (const [key, sessions] of sessionsByExercise(logs)) {
    const exercise = getExercise(key);
    // Keys are permanent, so every saved key has an exercise.
    if (!exercise) continue;
    const latest = sessions[sessions.length - 1];
    const first = sessions.find((session) => hasWeight(session) === hasWeight(latest)) as StrengthSession;
    const bestOf = (session: StrengthSession) => ({ performedOn: session.performedOn, set: session.sets[0] });
    entries.push({
      key,
      name: exercise.name,
      measure: exercise.measure,
      loaded: exercise.loaded,
      perDumbbell: isDumbbellExercise(exercise),
      first: first === latest ? null : bestOf(first),
      latest: bestOf(latest),
    });
  }
  return entries.sort((a, b) => b.latest.performedOn.localeCompare(a.latest.performedOn) || a.name.localeCompare(b.name));
}

/** The list shows this many exercises, then folds the rest. */
export const strengthListShown = 5;
export const strengthListNote = "Your best set, first time and latest: the heaviest weight, then the most reps.";
export const strengthLimitNote = `Only your latest ${limits.max_workouts.toLocaleString("en-US")} workouts are read.`;

/** The exercise details that a set needs to be put into words. */
type SetSubject = Pick<StrengthEntry, "measure" | "loaded" | "perDumbbell">;

function amountText(amount: number, measure: Measure): string {
  return measure === "seconds" ? `${amount} s` : `${amount} ${amount === 1 ? "rep" : "reps"}`;
}

// Examples: "10 × 45 kg", "10 × 12 kg per dumbbell", "12 reps", "30 s", "8 reps, no weight saved"
export function strengthSetText(entry: SetSubject, set: StrengthSet, units: PreferredUnits): string {
  if (set.weightKg === null) return `${amountText(set.amount, entry.measure)}${entry.loaded ? ", no weight saved" : ""}`;
  const amount = entry.measure === "seconds" ? `${set.amount} s` : String(set.amount);
  return `${amount} × ${formatWeight(set.weightKg, units)} ${weightUnit(units)}${entry.perDumbbell ? " per dumbbell" : ""}`;
}

/**
 * The best set of one whole workout, for the Recent workouts list: "Barbell back squat, 8 × 45 kg". The same rule as the
 * strength list: the heaviest weight, then the most reps. A weight per dumbbell counts as saved. Reps come before a
 * hold, because seconds and reps cannot be compared. Null when no saved exercise is known.
 */
export function bestSetText(rows: EarlierLog["workout_log_sets"], units: PreferredUnits): string | null {
  const sets = rows.flatMap((row) => {
    const exercise = getExercise(row.exercise_key);
    if (!exercise) return [];
    return [{ exercise, set: { amount: row.reps ?? row.seconds ?? 0, weightKg: !exercise.loaded || row.weight_kg === null ? null : Number(row.weight_kg) } }];
  });
  const holds = (item: (typeof sets)[number]) => (item.set.weightKg === null && item.exercise.measure === "seconds" ? 1 : 0);
  // The name settles a tie, so the list does not change between visits.
  const [best] = sets.sort((a, b) => holds(a) - holds(b) || compareSets(b.set, a.set) || a.exercise.name.localeCompare(b.exercise.name));
  if (!best) return null;
  const { measure, loaded, name } = best.exercise;
  return `${name}, ${strengthSetText({ measure, loaded, perDumbbell: isDumbbellExercise(best.exercise) }, best.set, units)}`;
}

/** From the first best set to the latest: the weight when it changed, otherwise the reps or seconds. Plain, never good or bad. */
export function strengthChangeText(entry: StrengthEntry, units: PreferredUnits): string {
  if (!entry.first) return "Nothing to compare yet";
  const [from, to] = [entry.first.set, entry.latest.set];
  const sign = (value: number) => (value < 0 ? "−" : "+");
  const weight = (to.weightKg ?? 0) - (from.weightKg ?? 0);
  if (Math.abs(weight) >= limits.same_weight_kg) {
    // From the numbers on screen, so the three always add up.
    const shown = Number(formatWeight(to.weightKg ?? 0, units)) - Number(formatWeight(from.weightKg ?? 0, units));
    return `${sign(shown)}${Math.abs(Math.round(shown * 10) / 10)} ${weightUnit(units)}${entry.perDumbbell ? " per dumbbell" : ""}`;
  }
  const amount = to.amount - from.amount;
  return amount === 0 ? "No change" : `${sign(amount)}${amountText(Math.abs(amount), entry.measure)}`;
}
