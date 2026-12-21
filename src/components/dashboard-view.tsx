import Link from "next/link";
import { Icon } from "@/components/icon";
import { FailedBlock } from "@/components/failed-block";
import { MealEatenToggle } from "@/components/meal-eaten-toggle";
import { NextStepCard } from "@/components/next-step-card";
import { SetupCard } from "@/components/setup-card";
import { CaloriesLeft } from "@/components/today-summary";
import type { DashboardResult } from "@/lib/dashboard-data";
import { formatKcal } from "@/lib/remaining-format";
import { isFirstVisit } from "@/lib/setup-steps";

const rowLink = "inline-flex min-h-11 shrink-0 items-center px-2 text-sm font-semibold underline";

// Today answers "what do I do now?" in four blocks: calories left, meals, workout, and one next step.
// Add food is the only primary button. Rendered on the server with the user's today (see requestClock);
// saves on this page re-render it from their server actions.
export function DashboardView({ result }: { result: DashboardResult }) {
  const addFood = <Link className="btn-primary" href="/meals/new">Add food</Link>;

  if (!result.ok) {
    return (
      <>
        <p className="alert-danger mt-6" role="alert">{result.error}</p>
        <div className="mt-6">{addFood}</div>
      </>
    );
  }

  const { target, totals, planned_kcal, meals, workout, setup, checkIn } = result;
  if (isFirstVisit(setup)) return <SetupCard flags={setup} />;
  const { logged, nextUp, restUntil } = workout === "error" ? { logged: [], nextUp: null, restUntil: null } : workout;

  return (
    <div className="mt-6 grid gap-5 md:grid-cols-2 md:gap-[30px]">
      <section aria-label="Calories left" className="card md:col-span-2">
        <CaloriesLeft plannedKcal={planned_kcal} target={target} totals={totals} />
      </section>

      <section className="card">
        {/* The button sits beside the heading, so a long list of meals never pushes it off the screen. */}
        <div className="flex items-center justify-between gap-3">
          <h2 className="section-title flex items-center gap-2"><Icon className="size-5 text-accent-text" name="meals" />Meals</h2>
          {addFood}
        </div>
        {meals.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No meals saved today.</p>
        ) : (
          <ul className="mt-2 grid">
            {meals.map((meal) => (
              <li className="flex items-center justify-between gap-2 text-sm" key={meal.id}>
                <MealEatenToggle eaten={meal.eaten} future={false} label={meal.label} mealId={meal.id}>
                  <span className="min-w-0 break-words"><span className="font-bold">{meal.label}</span> <span className="text-muted">· {formatKcal(meal.totals.kcal)}{meal.eaten ? "" : " · planned"}</span></span>
                </MealEatenToggle>
                <Link aria-label={`Edit ${meal.label}`} className={rowLink} href={`/meals/${meal.id}`}>Edit</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Without a training plan there is nothing to show here: the next step below asks for one. */}
      {workout === "error" && <FailedBlock as="h2" title="Workout" what="Your workout" />}
      {(nextUp || logged.length > 0) && (
        <section className="card">
          <h2 className="section-title flex items-center gap-2"><Icon className="size-5 text-accent-text" name="workouts" />Workout</h2>
          {logged.length > 0 ? (
            <ul className="mt-2 grid">
              {logged.map((log) => (
                <li className="flex items-center justify-between gap-3 text-sm" key={log.id}>
                  <span><span className="font-bold">{log.day_name}</span> <span className="text-muted">· {log.set_count} {log.set_count === 1 ? "set" : "sets"}</span></span>
                  <Link aria-label={`Edit ${log.day_name}`} className={rowLink} href={`/workouts/log/${log.id}`}>Edit</Link>
                </li>
              ))}
            </ul>
          ) : nextUp?.status === "next" && restUntil ? (
            <>
              <p className="mt-3 font-semibold">Rest day</p>
              <p className="mt-1 text-sm text-muted">Next: {nextUp.dayName} on {restUntil} · {nextUp.done} of {nextUp.planned} done this week</p>
              <Link className="inline-flex min-h-11 items-center text-sm font-semibold underline" href={`/workouts/log/new?day=${nextUp.dayKey}`}>Train today instead</Link>
            </>
          ) : nextUp?.status === "next" ? (
            <>
              <p className="mt-3 text-sm text-muted">Next up · {nextUp.done} of {nextUp.planned} done this week</p>
              <Link className="btn-secondary mt-3" href={`/workouts/log/new?day=${nextUp.dayKey}`}>Log {nextUp.dayName}</Link>
            </>
          ) : (
            <p className="mt-3 text-sm text-muted">All {nextUp?.planned} planned workouts are done this week. Rest well. <Link className="font-semibold text-ink underline" href="/workouts">See your plan</Link></p>
          )}
        </section>
      )}

      <NextStepCard checkIn={checkIn} className="md:col-span-2" setup={setup} />
    </div>
  );
}
