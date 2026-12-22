"use client";

import Link from "next/link";
import { useAnimatedNumber } from "@/lib/animated-number";
import { termId } from "@/lib/glossary";
import type { MealTotals } from "@/lib/meal";
import type { DayTotalsResult } from "@/lib/meal-days-data";
import { describeRemaining, formatGrams, progressPercent } from "@/lib/remaining-format";
import { remainingTargets, type DailyTargets } from "@/lib/suggestions";


const number = (value: number) => Math.round(value).toLocaleString("en-US");

// A thin bar. It is decoration only: the numbers beside it say the same thing.
export function Bar({ percent, over }: { percent: number; over: boolean }) {
  return (
    <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-track">
      {/* The curve and 800 ms match useAnimatedNumber, so the bar and the number arrive together. */}
      <div
        className={`h-full rounded-full transition-[width] duration-[800ms] ease-[cubic-bezier(0.215,0.61,0.355,1)] motion-reduce:transition-none ${over ? "bg-warn" : "bg-accent"}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

// Eaten, target, and left for one day. With no saved target it links to set one.
// plannedKcal: meals saved for the day but not ticked as eaten yet. They are not in the totals.
export function DayTotals({ target, totals, plannedKcal = 0 }: { target: DailyTargets | null; totals: MealTotals; plannedKcal?: number }) {
  if (!target) {
    return (
      <p className="mt-3 text-muted">
        Totals need a saved calorie target. <Link className="font-semibold underline" href="/start">Set up a target</Link>, then save it to your account.
      </p>
    );
  }
  return <DayTotalsBody plannedKcal={plannedKcal} target={target} totals={totals} />;
}

// The numbers count to their new value when a meal is ticked (useAnimatedNumber). The bars slide by CSS.
// "Over" is decided from the real totals, so a colour never flickers while a number is counting.
function DayTotalsBody({ target, totals, plannedKcal }: { target: DailyTargets; totals: MealTotals; plannedKcal: number }) {
  const left = remainingTargets(target, totals);
  const kcalShown = useAnimatedNumber(totals.kcal);
  const kcalLeftShown = target.kcal - kcalShown;
  // Rounded like the text, so a colour never says "over" next to "Target reached".
  const caloriesOver = Math.round(left.kcal) < 0;
  // Fiber is null when any food that day has no fiber value, so a partial total is never shown.
  // Protein comes first and is shown larger; carbs, fat and fiber are second.
  const tiles = [
    { name: "Protein", eaten: totals.protein_g as number | null, goal: target.protein_g, left: left.protein_g as number | null, primary: true },
    { name: "Carbs", eaten: totals.carbs_g as number | null, goal: target.carbs_g, left: left.carbs_g as number | null },
    { name: "Fat", eaten: totals.fat_g as number | null, goal: target.fat_g, left: left.fat_g as number | null },
    { name: "Fiber", eaten: totals.fiber_incomplete ? null : totals.fiber_g, goal: target.fiber_g, left: left.fiber_g },
  ];

  return (
    <>
      <div className="mt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p>
            <span className="metric">{number(kcalShown)}</span>
            <span className="ml-2 text-base text-muted">of {number(target.kcal)} kcal</span>
          </p>
          <p className={`text-base font-semibold ${caloriesOver ? "text-warn" : "text-ink"}`}>
            {describeRemaining(kcalLeftShown, "kcal")}
          </p>
        </div>
        <Bar over={caloriesOver} percent={progressPercent(totals.kcal, target.kcal)} />
        {plannedKcal > 0 && <p className="mt-2 side-note">+{number(plannedKcal)} kcal planned, not ticked as eaten yet.</p>}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((tile) => (
          <MacroTile eaten={tile.eaten} goal={tile.goal} key={tile.name} left={tile.left} name={tile.name} primary={tile.primary} />
        ))}
      </dl>
      {totals.fiber_incomplete && <p className="mt-3 side-note">Some foods have no fiber listed, so fiber is not totalled.</p>}
    </>
  );
}

// One macro tile. Its own component because each animated number needs its own hook.
function MacroTile({ name, eaten, goal, left, primary = false }: { name: string; eaten: number | null; goal: number; left: number | null; primary?: boolean }) {
  const eatenShown = useAnimatedNumber(eaten ?? 0);
  const over = left !== null && Math.round(left) < 0;
  return (
    <div className="tile p-3">
      <dt className="side-note">{name}</dt>
      <dd className={`mt-1 font-medium tabular-nums ${eaten === null ? "text-base" : primary ? "text-2xl" : "text-lg"}`}>{eaten === null ? "Incomplete" : formatGrams(eatenShown)}</dd>
      <dd className="side-note">of {formatGrams(goal)}</dd>
      {eaten !== null && (
        <>
          <dd><Bar over={over} percent={progressPercent(eaten, goal)} /></dd>
          <dd className={`mt-2 font-semibold ${over ? "text-warn" : "text-ink"}`}>
            {describeRemaining(goal - eatenShown, "g")}
          </dd>
        </>
      )}
    </div>
  );
}

// Today's calories left, with the macros in one line. Food has the full tiles, with fiber.
export function CaloriesLeft({ target, totals, plannedKcal }: { target: DailyTargets | null; totals: MealTotals; plannedKcal: number }) {
  if (!target) return <DayTotals target={null} totals={totals} />;
  return <CaloriesLeftBody plannedKcal={plannedKcal} target={target} totals={totals} />;
}

// "1,233 kcal left" with the number large and the words beside it. "Target reached" has no number.
function BigRemaining({ text, over }: { text: string; over: boolean }) {
  const [, value, words] = /^([\d,]+) (.+)$/.exec(text) ?? [];
  if (!value) return <p className="group-title">{text}</p>;
  return <p className={over ? "text-warn" : ""}><span className="metric-main">{value}</span> <span className="ml-1 text-xl font-medium">{words}</span></p>;
}

function CaloriesLeftBody({ target, totals, plannedKcal }: { target: DailyTargets; totals: MealTotals; plannedKcal: number }) {
  const kcalShown = useAnimatedNumber(totals.kcal);
  const over = Math.round(target.kcal - totals.kcal) < 0;
  const macros = [
    { name: "Protein", eaten: totals.protein_g, goal: target.protein_g },
    { name: "Carbs", eaten: totals.carbs_g, goal: target.carbs_g },
    { name: "Fat", eaten: totals.fat_g, goal: target.fat_g },
  ];
  return (
    <>
      <BigRemaining over={over} text={describeRemaining(target.kcal - kcalShown, "kcal")} />
      <Bar over={over} percent={progressPercent(totals.kcal, target.kcal)} />
      <p className="mt-2 side-note">
        {number(kcalShown)} eaten <span>of {number(target.kcal)} kcal</span>
        {plannedKcal > 0 && <span> · +{number(plannedKcal)} planned</span>}
      </p>
      <dl className="mt-3 grid grid-cols-3 gap-4 md:flex md:gap-8">
        {macros.map((macro) => (
          <div className="md:flex md:items-baseline md:gap-2" key={macro.name}>
            <dt className="side-note">{macro.name}</dt>
            <dd className="font-semibold tabular-nums">{number(macro.eaten)}/{formatGrams(macro.goal)}</dd>
          </div>
        ))}
      </dl>
      <Link className="side-note -mb-3 mt-1 inline-flex min-h-11 items-center underline" href={`/glossary#${termId("Macros")}`}>What are macros?</Link>
    </>
  );
}

const emptyTotals: MealTotals = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, fiber_incomplete: false };

// Today's eaten, target, and left, read on the server for the user's today (see requestClock).
export function TodaySummary({ target, totals }: { target: DailyTargets | null; totals: DayTotalsResult }) {
  return (
    <section className="card mt-6">
      <h2 className="section-title">Today</h2>
      {!target && <DayTotals target={null} totals={emptyTotals} />}
      {target && !totals.ok && <p className="alert-danger mt-3" role="alert">Today&apos;s totals are not available right now. Please try again.</p>}
      {target && totals.ok && <DayTotals plannedKcal={totals.planned.kcal} target={target} totals={totals.totals} />}
    </section>
  );
}
