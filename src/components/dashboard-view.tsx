import Link from "next/link";
import { Icon } from "@/components/icon";
import { FailedBlock } from "@/components/failed-block";
import { LogAgain } from "@/components/log-again";
import { MealEatenToggle } from "@/components/meal-eaten-toggle";
import { NextStepCard } from "@/components/next-step-card";
import { SetupCard } from "@/components/setup-card";
import { CaloriesLeft } from "@/components/today-summary";
import type { DashboardResult, WorkoutPreview } from "@/lib/dashboard-data";
import type { DailyTargets } from "@/lib/suggestions";
import type { NextUp } from "@/lib/workouts/next-up";
import { mealName } from "@/lib/meal-name";
import { formatGrams, formatKcal, tickText } from "@/lib/remaining-format";
import { isFirstVisit } from "@/lib/setup-steps";

// The first exercises of the next workout. When they could not be read there is only the button.
function Exercises({ preview }: { preview: WorkoutPreview | null }) {
  if (!preview) return <div className="h-3" />;
  return (
    <ul className="mb-4 mt-3 grid gap-2">
      {preview.exercises.map((exercise) => (
        <li className="flex flex-wrap items-baseline justify-between gap-x-3" key={exercise.name}>
          <span className="font-semibold">{exercise.name}</span>
          <span className="side-note">{exercise.sets}</span>
        </li>
      ))}
      {preview.more > 0 && <li className="side-note">and {preview.more} more</li>}
    </ul>
  );
}

// The end of setup, in place of the usual blocks until the first meal or workout is saved (isPlanReady): there is nothing
// to count yet, so it shows what the plan is and the two ways to begin.
function PlanReadyCard({ target, nextUp, restUntil, preview }: { target: DailyTargets; nextUp: Extract<NextUp, { status: "next" }>; restUntil: string | null; preview: WorkoutPreview | null }) {
  const macros = [["Protein", target.protein_g], ["Carbs", target.carbs_g], ["Fat", target.fat_g]] as const;
  return (
    <section aria-labelledby="ready-title" className="card">
      <h2 className="group-title flex items-center gap-3" id="ready-title">
        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-on-accent"><Icon className="size-5" name="check" /></span>
        Your plan is ready
      </h2>
      <div className="mt-6 grid gap-6 md:grid-cols-2 md:gap-8">
        <div className="flex flex-col">
          <h3 className="side-note">Your target every day</h3>
          <p className="mt-1"><span className="metric-main">{Math.round(target.kcal).toLocaleString("en-US")}</span> <span className="ml-1 text-xl font-medium">kcal</span></p>
          <dl className="mb-4 mt-4 grid grid-cols-3 gap-4">
            {macros.map(([name, grams]) => <div key={name}><dt className="side-note">{name}</dt><dd className="font-semibold tabular-nums">{formatGrams(grams)}</dd></div>)}
          </dl>
          <Link className="btn-primary mt-auto" href="/meals/new">Add your first meal</Link>
          <Link className="btn-ghost mt-2" href="/meals/plan">Or plan a full day of meals</Link>
        </div>
        <div className="flex flex-col border-t border-line pt-6 md:border-l md:border-t-0 md:pl-8 md:pt-0">
          <h3 className="side-note">Your first workout</h3>
          <p className="mt-1 section-title">{nextUp.dayName}</p>
          {restUntil && <p className="side-note">Suggested for {restUntil}. Any day is fine.</p>}
          <Exercises preview={preview} />
          {/* The space under it is as tall as the link beside it, so the two buttons line up. */}
          <Link className="btn-secondary mt-auto md:mb-13" href={`/workouts/log/new?day=${nextUp.dayKey}`}>Start workout</Link>
        </div>
      </div>
    </section>
  );
}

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

  const { target, totals, planned_kcal, meals, usualMeals, workout, setup, checkIn } = result;
  if (isFirstVisit(setup)) return <SetupCard flags={setup} />;
  const { logged, nextUp, restUntil, preview } = workout === "error" ? { logged: [], nextUp: null, restUntil: null, preview: null } : workout;

  if (result.planReady && target && nextUp?.status === "next") {
    return (
      <div className="mt-6 card-grid">
        <PlanReadyCard nextUp={nextUp} preview={preview} restUntil={restUntil} target={target} />
        <NextStepCard checkIn={checkIn} setup={setup} />
      </div>
    );
  }

  // The card is named after the workout to do, so it says what is next at a glance.
  const workoutTitle = logged.length > 0 || nextUp?.status !== "next" ? "Workout" : restUntil ? "Rest day" : nextUp.dayName;

  return (
    <div className="mt-4 card-grid md:mt-6 md:grid-cols-2">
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
          <p className="mt-3 text-muted">No meals saved today.</p>
        ) : (
          <ul className="mt-2 grid">
            {meals.map((meal) => (
              <li className="flex min-h-13 items-center justify-between gap-2" key={meal.id}>
                <MealEatenToggle
                  answer={tickText(meal.totals, totals.protein_g, target?.protein_g ?? null)}
                  detail={`${formatKcal(meal.totals.kcal)}${meal.eaten ? "" : " · planned"}`}
                  eaten={meal.eaten}
                  future={false}
                  label={meal.label}
                  mealId={meal.id}
                >
                  {mealName(meal.items) || meal.label}
                </MealEatenToggle>
                <Link aria-label={`Edit ${meal.label}`} className="btn-icon -mr-3" href={`/meals/${meal.id}`} title="Edit"><Icon className="size-5" name="chevron-right" /></Link>
              </li>
            ))}
          </ul>
        )}
        <LogAgain meals={usualMeals} />
      </section>

      {/* Without a training plan there is nothing to show here: the next step below asks for one. */}
      {workout === "error" && <FailedBlock as="h2" title="Workout" what="Your workout" />}
      {(nextUp || logged.length > 0) && (
        <section className="card flex flex-col">
          {/* As tall as the Meals heading with its button, so the two titles line up side by side. */}
          <h2 className="section-title flex items-center gap-2 md:min-h-11"><Icon className="size-5 text-accent-text" name="workouts" />{workoutTitle}</h2>
          {logged.length > 0 ? (
            <ul className="mt-2 grid">
              {logged.map((log) => (
                <li className="flex items-center justify-between gap-3" key={log.id}>
                  <span><span className="font-semibold">{log.day_name}</span> <span className="text-muted">· {log.set_count} {log.set_count === 1 ? "set" : "sets"}</span></span>
                  <Link aria-label={`Edit ${log.day_name}`} className="btn-icon -mr-3" href={`/workouts/log/${log.id}`} title="Edit"><Icon className="size-5" name="edit" /></Link>
                </li>
              ))}
            </ul>
          ) : nextUp?.status === "next" && restUntil ? (
            <>
              <p className="mt-1 side-note">Next workout: {nextUp.dayName} on {restUntil} · {nextUp.done} of {nextUp.planned} done this week</p>
              <Exercises preview={preview} />
              <Link className="btn-secondary mt-auto" href={`/workouts/log/new?day=${nextUp.dayKey}`}>Train today instead</Link>
            </>
          ) : nextUp?.status === "next" ? (
            <>
              <p className="mt-1 side-note">Next workout · {nextUp.done} of {nextUp.planned} done this week</p>
              <Exercises preview={preview} />
              <Link className="btn-secondary mt-auto" href={`/workouts/log/new?day=${nextUp.dayKey}`}>Start workout</Link>
            </>
          ) : (
            <p className="mt-3 text-muted">All {nextUp?.planned} planned workouts are done this week. Rest well. <Link className="font-semibold text-ink underline" href="/workouts">See your plan</Link></p>
          )}
        </section>
      )}

      <NextStepCard checkIn={checkIn} className="md:col-span-2" setup={setup} />
    </div>
  );
}
