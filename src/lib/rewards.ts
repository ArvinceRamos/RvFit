// The small rewards on web and phone (RD-7): the week strip and the Monday recap on Today, and the finish screen after a
// workout. The rules are here so both sides say the same; docs/PHASE4.md has them in plain words. The answer to a meal's
// tick is tickText in remaining-format.ts, because it runs in the browser and this file brings the exercise list with it.
// Never here: streaks, scores, praise for eating less, or a word about something that went down or was missed.
import { weekDates, weekStart } from "@/lib/week";
import type { PreferredUnits } from "@/lib/weigh-in";
import { calculationConfig } from "@/lib/calc/config";
import { getExercise, isDumbbellExercise } from "@/lib/workouts/exercises";
import type { NextUp } from "@/lib/workouts/next-up";
import type { EarlierLog } from "@/lib/workouts/progression";
import { weekdayNames } from "@/lib/workouts/schedule";
import { compareSets, sessionsByExercise, strengthChangeText, strengthSetText, type StrengthSession } from "@/lib/workouts/strength";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

// ---- Week strip ----

/** words: the day for a screen reader. A missed day and a later day look the same: an empty circle. */
export type StripDay = { date: string; letter: string; food: boolean; workout: boolean; isToday: boolean; words: string };
/** The texts are null when there is nothing to count, so a new week never opens with zeros. */
export type WeekStrip = { days: StripDay[]; daysText: string | null; workoutsText: string | null };

/** "of 3 workouts" while the count is the plan's own count, otherwise only "workouts": an extra one is not "4 of 3". */
export function workoutWords(count: number, nextUp: NextUp | null): string {
  if (nextUp && nextUp.done === count) return `of ${plural(nextUp.planned, "workout")}`;
  return count === 1 ? "workout" : "workouts";
}

const daysLogged = (dates: Iterable<string>) => `${plural([...dates].length, "day")} logged`;

/**
 * Monday to Sunday of the user's week. A day is logged when a meal on it is ticked as eaten; a planned meal is not.
 * workouts is null when they could not be read: then the strip shows only food.
 */
export function weekStrip({ today, meals, workouts, nextUp }: {
  today: string;
  meals: readonly { meal_date: string; eaten: boolean }[];
  workouts: readonly { performed_on: string }[] | null;
  nextUp: NextUp | null;
}): WeekStrip {
  const dates = weekDates(today);
  const eaten = new Set(meals.filter((meal) => meal.eaten).map((meal) => meal.meal_date));
  const trained = (workouts ?? []).filter((workout) => dates.includes(workout.performed_on));
  const days = dates.map((date, index) => {
    const food = eaten.has(date);
    const workout = trained.some((item) => item.performed_on === date);
    const isToday = date === today;
    const what = food && workout ? "food logged, workout done" : food ? "food logged" : workout ? "workout done" : isToday ? "nothing logged yet" : date < today ? "nothing logged" : null;
    const name = `${weekdayNames[index]}${isToday ? ", today" : ""}`;
    return { date, letter: weekdayNames[index][0], food, workout, isToday, words: what ? `${name}: ${what}` : name };
  });
  const logged = days.filter((day) => day.food).map((day) => day.date);
  return {
    days,
    daysText: logged.length > 0 ? daysLogged(logged) : null,
    workoutsText: trained.length > 0 ? `${trained.length} ${workoutWords(trained.length, nextUp)}` : null,
  };
}

// ---- What went up ----

/** More weight on this machine is more help, so a heavier set is not a gain. It is left out. */
const helpedExercises: readonly string[] = ["assisted-pull-up-machine"];
const sameWeightKg = calculationConfig.workouts.strength.same_weight_kg;

export type Gain = {
  name: string;
  /** "+2.5 kg", "+1 rep" or "+5 s". */
  change: string;
  /** "Now 8 × 42.5 kg, last time 8 × 40 kg" */
  detail: string;
};
type RankedGain = Gain & { each: string; kg: number; amount: number };

const total = (session: StrengthSession) => session.sets.reduce((sum, set) => sum + set.amount, 0);

/**
 * What went up on one exercise between two sessions, or null. Null also covers the same and less: neither is ever shown.
 * First the best set: more weight, or more reps at the same weight. With the same best set, more reps over all sets,
 * when every set used that weight. A blank weight is unknown, so nothing is claimed from it.
 */
function gainBetween(key: string, before: StrengthSession | undefined, now: StrengthSession, units: PreferredUnits): RankedGain | null {
  const exercise = getExercise(key);
  if (!exercise || !before || helpedExercises.includes(key)) return null;
  const [from, to] = [before.sets[0], now.sets[0]];
  if (exercise.loaded && (from.weightKg === null || to.weightKg === null)) return null;

  const { name, measure, loaded } = exercise;
  const change = (first: typeof from, latest: typeof to) =>
    strengthChangeText({ key, name, measure, loaded, perDumbbell: false, first: { performedOn: before.performedOn, set: first }, latest: { performedOn: now.performedOn, set: latest } }, units);
  const better = compareSets(to, from);
  if (better > 0) {
    const kg = (to.weightKg ?? 0) - (from.weightKg ?? 0);
    const heavier = kg >= sameWeightKg;
    const perDumbbell = isDumbbellExercise(exercise);
    return {
      name,
      change: change(from, to),
      detail: `Now ${strengthSetText({ measure, loaded, perDumbbell }, to, units)}, last time ${strengthSetText({ measure, loaded, perDumbbell: false }, from, units)}`,
      each: heavier && perDumbbell ? " per dumbbell" : "",
      kg: heavier ? kg : 0,
      amount: heavier ? 0 : to.amount - from.amount,
    };
  }
  const oneWeight = [...before.sets, ...now.sets].every((set) => Math.abs((set.weightKg ?? 0) - (to.weightKg ?? 0)) < sameWeightKg);
  const more = total(now) - total(before);
  if (better < 0 || !oneWeight || more <= 0) return null;
  const amount = (value: number) => ({ amount: value, weightKg: null });
  return {
    name,
    change: change(amount(total(before)), amount(total(now))),
    detail: `${measure === "seconds" ? `${total(now)} s` : plural(total(now), "rep")} over all sets, last time ${total(before)}${measure === "seconds" ? " s" : ""}`,
    each: "",
    kg: 0,
    amount: more,
  };
}

// ---- Finish screen ----

export type FinishedWorkout = EarlierLog & { duration_min: number | null };
export type Finish = {
  /** Sets done for each exercise, in the order of the workout. One mark is drawn per set. */
  groups: number[];
  setCount: number;
  /** "4 exercises · 45 min" */
  detail: string;
  /** What went up since the last workout with the same exercise. Empty when nothing did, or there is nothing to compare. */
  gains: Gain[];
  /** What was done, shown when gains is empty. best is null when a set says nothing on its own. */
  done: { name: string; sets: string; best: string | null }[];
  /** True when no earlier workout has any of these exercises. */
  first: boolean;
};

/** earlier: workouts before this one, newest first, or null when they could not be read. log's sets are in workout order. */
export function finishSummary(log: FinishedWorkout, earlier: readonly EarlierLog[] | null, units: PreferredUnits): Finish {
  const sets = new Map<string, number>();
  for (const { exercise_key } of log.workout_log_sets) sets.set(exercise_key, (sets.get(exercise_key) ?? 0) + 1);
  const now = sessionsByExercise([log]);
  const lastTime = (key: string) => {
    const last = earlier?.find((item) => item.workout_log_sets.some((set) => set.exercise_key === key));
    return last && sessionsByExercise([last]).get(key)?.[0];
  };
  const pairs = [...now].map(([key, [session]]) => ({ key, session, before: lastTime(key) }));
  return {
    groups: [...sets.values()],
    setCount: log.workout_log_sets.length,
    detail: `${plural(sets.size, "exercise")}${log.duration_min === null ? "" : ` · ${log.duration_min} min`}`,
    gains: pairs.flatMap(({ key, session, before }) => {
      const gain = gainBetween(key, before, session, units);
      return gain ? [{ name: gain.name, change: gain.change, detail: gain.detail }] : [];
    }),
    done: pairs.flatMap(({ key, session }) => {
      const exercise = getExercise(key);
      if (!exercise) return [];
      return [{
        name: exercise.name,
        sets: plural(sets.get(key) ?? 0, "set"),
        best: helpedExercises.includes(key)
          ? null
          : strengthSetText({ measure: exercise.measure, loaded: exercise.loaded, perDumbbell: isDumbbellExercise(exercise) }, session.sets[0], units),
      }];
    }),
    first: earlier !== null && pairs.every(({ before }) => !before),
  };
}

// ---- Monday recap ----

/**
 * The recap shows on Monday, in the user's time zone, until the first meal is ticked or the first workout is saved.
 * Then the strip has something to show. On Tuesday it is gone either way.
 */
export function isRecapTime(today: string, loggedThisWeek: boolean): boolean {
  return weekStart(today) === today && !loggedThisWeek;
}

/**
 * Last week (from..to) in one line: "4 days logged, 3 workouts. Leg press up 2.5 kg." A part with nothing in it is left
 * out, and after an empty week there is no recap. logs: every workout, newest first.
 */
export function recapText({ from, to, meals, logs, units }: {
  from: string;
  to: string;
  meals: readonly { meal_date: string; eaten: boolean }[];
  logs: readonly EarlierLog[];
  units: PreferredUnits;
}): string | null {
  const lastWeek = (date: string) => date >= from && date <= to;
  const logged = new Set(meals.filter((meal) => meal.eaten && lastWeek(meal.meal_date)).map((meal) => meal.meal_date));
  const workouts = logs.filter((log) => lastWeek(log.performed_on)).length;
  const counts = [logged.size > 0 ? daysLogged(logged) : null, workouts > 0 ? plural(workouts, "workout") : null].filter(Boolean).join(", ");
  if (!counts) return null;

  // One exercise only: the one that gained the most weight, or else the most reps. It is compared with the last session
  // before the week, or with the first one in it when the exercise is new.
  const gains = [...sessionsByExercise(logs)].flatMap(([key, sessions]) => {
    const during = sessions.filter((session) => lastWeek(session.performedOn));
    const before = sessions.filter((session) => session.performedOn < from).at(-1) ?? during[0];
    return during.flatMap((session) => gainBetween(key, before, session, units) ?? []);
  });
  const [best] = gains.sort((a, b) => b.kg - a.kg || b.amount - a.amount || a.name.localeCompare(b.name));
  return `${counts}.${best ? ` ${best.name} up ${best.change.slice(1)}${best.each}.` : ""}`;
}
