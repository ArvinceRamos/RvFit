"use client";

import Link from "next/link";
import { useAnimatedNumber } from "@/lib/animated-number";
import type { MealTotals } from "@/lib/meal";
import type { DayTotalsResult } from "@/lib/meal-days-data";
import { describeFiber, describeMacroLeft, describeRemaining, formatGrams, progressPercent } from "@/lib/remaining-format";
import type { DailyTargets } from "@/lib/suggestions";

const number = (value: number) => Math.round(value).toLocaleString("en-US");

// A thin bar. It is decoration only: the numbers beside it say the same thing. soft is the quieter green of the macros.
export function Bar({ percent, over, soft = false }: { percent: number; over: boolean; soft?: boolean }) {
  return (
    <div aria-hidden className={`overflow-hidden rounded-full bg-track ${soft ? "h-1.5" : "h-2.5"}`}>
      {/* The curve and 800 ms match useAnimatedNumber, so the bar and the number arrive together. */}
      <div
        className={`h-full rounded-full transition-[width] duration-[800ms] ease-[cubic-bezier(0.215,0.61,0.355,1)] motion-reduce:transition-none ${over ? "bg-warn" : soft ? "bg-accent-soft" : "bg-accent"}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

function NoTarget() {
  return (
    <p className="text-muted">
      Totals need a saved calorie target. <Link className="font-semibold underline" href="/start">Set up a target</Link>, then save it to your account.
    </p>
  );
}

// "1,233 kcal left" with the number large and the words beside it. "Target reached" has no number.
function BigRemaining({ kcal, over, main = false }: { kcal: number; over: boolean; main?: boolean }) {
  const text = describeRemaining(kcal, "kcal");
  const [, value, words] = /^([\d,]+) (.+)$/.exec(text) ?? [];
  if (!value) return <p className="group-title">{text}</p>;
  return (
    <p className={over ? "text-warn" : ""}>
      <span className={main ? "metric-main" : "metric"}>{value}</span> <span className={`ml-1 font-medium ${main ? "text-xl" : ""}`}>{words}</span>
    </p>
  );
}

type Totals = { target: DailyTargets | null; totals: MealTotals; plannedKcal: number };

// Today's calories left, with one bar for the day and one for each macro.
// The numbers count to their new value when a meal is ticked (useAnimatedNumber). The bars slide by CSS.
// "Over" is decided from the real totals, rounded like the text, so a colour never flickers while a number is counting.
export function CaloriesLeft({ target, ...rest }: Totals) {
  return target ? <CaloriesLeftBody target={target} {...rest} /> : <NoTarget />;
}

function CaloriesLeftBody({ target, totals, plannedKcal }: Totals & { target: DailyTargets }) {
  const kcalShown = useAnimatedNumber(totals.kcal);
  const over = Math.round(target.kcal - totals.kcal) < 0;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <BigRemaining kcal={target.kcal - kcalShown} main over={over} />
        <p className="side-note md:text-right">
          {number(kcalShown)} <span>of {number(target.kcal)} eaten</span>
          {plannedKcal > 0 && <span> · +{number(plannedKcal)} planned</span>}
        </p>
      </div>
      <div className="mt-3"><Bar over={over} percent={progressPercent(totals.kcal, target.kcal)} /></div>
      <dl className="mt-4 grid grid-cols-3 gap-4 md:gap-8">
        <Macro eaten={totals.protein_g} goal={target.protein_g} name="Protein" />
        <Macro eaten={totals.carbs_g} goal={target.carbs_g} name="Carbs" />
        <Macro eaten={totals.fat_g} goal={target.fat_g} name="Fat" />
      </dl>
    </>
  );
}

// Its own component because each animated number needs its own hook.
function Macro({ name, eaten, goal }: { name: string; eaten: number; goal: number }) {
  const eatenShown = useAnimatedNumber(eaten);
  const over = Math.round(goal - eaten) < 0;
  return (
    <div title={`${formatGrams(eaten)} of ${formatGrams(goal)}`}>
      <dt className="side-note">{name}</dt>
      <dd className={`font-semibold tabular-nums ${over ? "text-warn" : ""}`}>
        {describeMacroLeft(goal - eatenShown)}
        <span className="sr-only"> ({formatGrams(eaten)} of {formatGrams(goal)} eaten)</span>
      </dd>
      <dd className="mt-2"><Bar over={over} percent={progressPercent(eaten, goal)} soft /></dd>
    </div>
  );
}

// The top card on Food: what is left, Add food, and the day's fiber, which is only shown here. Today has the macros.
export function FoodToday({ target, totals }: { target: DailyTargets | null; totals: DayTotalsResult }) {
  return (
    <section aria-label="Today so far" className="card mt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="section-title">Today</h2>
        <Link className="btn-primary" href="/meals/new">Add food</Link>
      </div>
      <div className="mt-2">
        {!target ? <NoTarget /> : totals.ok ? (
          <FoodTodayBody plannedKcal={totals.planned.kcal} target={target} totals={totals.totals} />
        ) : (
          <p className="alert-danger" role="alert">Today&apos;s totals are not available right now. Please try again.</p>
        )}
      </div>
    </section>
  );
}

function FoodTodayBody({ target, totals, plannedKcal }: Totals & { target: DailyTargets }) {
  const kcalShown = useAnimatedNumber(totals.kcal);
  const over = Math.round(target.kcal - totals.kcal) < 0;
  return (
    <>
      <BigRemaining kcal={target.kcal - kcalShown} over={over} />
      <div className="mt-2"><Bar over={over} percent={progressPercent(totals.kcal, target.kcal)} /></div>
      <p className="mt-2 side-note">
        {number(kcalShown)} <span>of {number(target.kcal)} kcal</span> eaten
        {plannedKcal > 0 && <span> · +{number(plannedKcal)} planned</span>}
      </p>
      <p className="mt-3">Fiber: <span className="font-semibold tabular-nums">{describeFiber(totals, target.fiber_g)}</span></p>
      {totals.fiber_incomplete && <p className="side-note">Some foods you ate have no fiber listed.</p>}
    </>
  );
}
