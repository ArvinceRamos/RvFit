"use client";

import Link from "next/link";
import { CopyMealButton } from "@/components/copy-meal-button";
import { CopyYesterdayButton } from "@/components/copy-yesterday-button";
import { DeleteMealButton } from "@/components/delete-meal-button";
import { Icon } from "@/components/icon";
import { MealEatenToggle } from "@/components/meal-eaten-toggle";
import { FoodToday } from "@/components/today-summary";
import { formatShortDay } from "@/lib/calendar-date";
import { dayPrepList, describeMealDay, mealDaysWindow, type MealDay, type MealDayMeal, type MealDayView } from "@/lib/meal-days";
import type { DayTotalsResult, MealDaysResult } from "@/lib/meal-days-data";
import { mealName } from "@/lib/meal-name";
import { formatGrams, formatKcal, tickText } from "@/lib/remaining-format";
import type { DailyTargets } from "@/lib/suggestions";

const tabs: { view: MealDayView; label: string }[] = [
  { view: "today", label: "Today" },
  { view: "upcoming", label: "Upcoming" },
  { view: "past", label: "History" },
];

const emptyText: Record<MealDayView, string> = {
  today: "No meals saved today yet.",
  upcoming: `No meals planned for the next ${mealDaysWindow} days.`,
  past: `No meals saved in the last ${mealDaysWindow} days.`,
};



function MealRow({ meal, date, today, dayProtein, proteinGoal }: { meal: MealDayMeal; date: string; today: string; dayProtein: number; proteinGoal: number | null }) {
  const status = meal.eaten ? null : date < today ? "Not eaten" : "Planned";
  return (
    <li className="border-t border-line pt-2 sm:flex sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <MealEatenToggle
          answer={tickText(meal.totals, dayProtein, date === today ? proteinGoal : null)}
          detail={<>{formatKcal(meal.totals.kcal)} · {formatGrams(meal.totals.protein_g)} protein{status && <> <span className="badge badge-quiet">{status}</span></>}</>}
          eaten={meal.eaten}
          future={date > today}
          label={meal.label}
          mealId={meal.id}
        >
          {mealName(meal.items) || meal.label}
        </MealEatenToggle>
        {/* Lined up with the name: the 22 px tick and its 12 px gap. */}
        <div className="grid gap-1 pl-[2.125rem] side-note">
          <p>Carbs {formatGrams(meal.totals.carbs_g)} · Fat {formatGrams(meal.totals.fat_g)}</p>
          <p>{meal.items.map((item) => `${item.name} ${item.grams} g`).join(" · ")}</p>
        </div>
      </div>
      {/* The padding plus the icons' own lines them up with the meal's name on a phone. */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-1 pl-[1.375rem] sm:pl-0">
        {date < today && <CopyMealButton mealId={meal.id} />}
        <Link aria-label={`Edit ${meal.label}`} className="btn-icon" href={`/meals/${meal.id}`} title="Edit"><Icon className="size-5" name="edit" /></Link>
        <DeleteMealButton mealId={meal.id} />
      </div>
    </li>
  );
}

function DayCard({ day, today, proteinGoal }: { day: MealDay; today: string; proteinGoal: number | null }) {
  const isToday = day.date === today;
  return (
    <li>
      {/* A closed card shows one summary line; opening it lists the meals. Today starts open. */}
      <details className="card group !py-2" open={isToday || undefined}>
        <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <span className="text-lg font-medium">{formatShortDay(day.date)}</span>
            {isToday && <span className="badge">Today</span>}
          </span>
          <span className="flex items-center gap-2 side-note">
            {describeMealDay(day, today)}
            <Icon className="size-5 transition-transform group-open:rotate-90" name="chevron-right" />
          </span>
        </summary>
        <ul className="mt-3 grid gap-3 pb-2">
          {day.meals.map((meal) => <MealRow date={day.date} dayProtein={day.eaten.protein_g} key={meal.id} meal={meal} proteinGoal={proteinGoal} today={today} />)}
        </ul>
        {day.meals.length > 1 && (
          <details className="group/prep border-t border-line pt-1">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
              Prep for the day
              <Icon className="size-5 text-muted transition-transform group-open/prep:rotate-90" name="chevron-right" />
            </summary>
            <p className="side-note">All meals together, as picked (cooked foods in cooked weight).</p>
            <ul className="mb-2 mt-2 grid gap-1 sm:grid-cols-2 sm:gap-x-6">
              {dayPrepList(day).map((food) => (
                <li className="flex justify-between gap-3" key={food.name}>
                  <span className="min-w-0">{food.name}</span>
                  <span className="shrink-0 font-semibold">{food.grams.toLocaleString("en-US")} g</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </details>
    </li>
  );
}

// The Food page body: what is left today with one main button (Add food), the tabs, and one card per day, rendered on the server for the user's
// today (see requestClock). Ticks, copies and deletes re-render the page from their server actions.
export function MealDaysView({ target, view, today, result, todayTotals }: {
  target: DailyTargets | null;
  view: MealDayView;
  today: string;
  result: MealDaysResult;
  todayTotals: DayTotalsResult;
}) {
  // The button stays mounted after a copy, so its message stays when the re-render finds nothing left to copy.
  const showCopy = view === "today" && result.ok;

  return (
    <>
      <FoodToday target={target} totals={todayTotals} />

      {showCopy && <CopyYesterdayButton count={result.yesterdayToCopy} today={today} />}

      {/* One connected tab bar. Each tab is its own URL, so they stay links. */}
      <nav aria-label="Meal days" className="segmented mt-6">
        {tabs.map((tab) => (
          <Link
            aria-current={tab.view === view ? "page" : undefined}
            href={tab.view === "today" ? "/meals" : `/meals?view=${tab.view}`}
            key={tab.view}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {view === "upcoming" && <div className="mt-6"><Link className="btn-secondary" href="/meals/plan">Plan meals</Link></div>}

      {!result.ok ? (
        <p className="alert-danger mt-6" role="alert">Your meals could not be loaded. Please try again.</p>
      ) : result.days.length === 0 ? (
        <p className="mt-6 text-muted">{emptyText[view]}</p>
      ) : (
        <ul className="card-grid mt-6">
          {result.days.map((day) => <DayCard day={day} key={day.date} proteinGoal={target?.protein_g ?? null} today={today} />)}
        </ul>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <Link className="btn-secondary" href="/foods">Browse foods</Link>
        <Link className="btn-secondary" href="/meals/settings">Food settings</Link>
      </div>
    </>
  );
}
