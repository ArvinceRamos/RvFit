import Link from "next/link";
import { Bar } from "@/components/today-summary";
import { progressPercent } from "@/lib/remaining-format";
import type { WeekDay, WeekResult } from "@/lib/week-data";
import { weekRow } from "@/lib/week-row";

// Calendar dates are plain "YYYY-MM-DD" text, so build the Date from its parts to avoid time zone shifts.
function dayParts(date: string): { weekday: string; short: string } {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(year, month - 1, day);
  return {
    weekday: new Intl.DateTimeFormat("en", { weekday: "long" }).format(value),
    short: new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(value),
  };
}

// One slim row: the day, then food and training. On a computer food and training are two columns.
function DayRow({ day, today }: { day: WeekDay; today: string }) {
  const { weekday, short } = dayParts(day.date);
  const { food, suggestion, empty } = weekRow(day, today);
  const isToday = day.date === today;
  return (
    <li
      aria-current={isToday ? "date" : undefined}
      className={`grid min-h-16 grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-4 px-4 py-2 md:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)] md:px-6 ${isToday ? "bg-selected" : ""}`}
    >
      <div className="self-start py-1 md:self-center">
        <h2 className="font-semibold"><span aria-hidden className="md:hidden">{weekday.slice(0, 3)}</span><span className="sr-only md:not-sr-only">{weekday}</span></h2>
        <p className={isToday ? "text-sm font-semibold" : "side-note"}>{isToday ? "Today" : short}</p>
      </div>
      {food && (
        <div className="py-1">
          <p className={day.date > today ? "text-muted" : ""}>{food}</p>
          {day.date <= today && day.target_kcal !== null && (
            <div className="mt-2"><Bar over={day.totals.kcal > day.target_kcal} percent={progressPercent(day.totals.kcal, day.target_kcal)} soft={!isToday} /></div>
          )}
        </div>
      )}
      {(empty || suggestion || day.workouts.length > 0) && (
        <div className="col-start-2 text-muted md:col-start-3">
          {day.workouts.map((workout) => (
            <p key={workout.id}>
              <Link className="inline-flex min-h-11 items-center font-semibold text-ink underline" href={`/workouts/log/${workout.id}`}>{workout.day_name}</Link>
              {" · "}{workout.set_count} {workout.set_count === 1 ? "set" : "sets"}
            </p>
          ))}
          {(suggestion ?? empty) && <p className="py-1">{suggestion ?? empty}</p>}
        </div>
      )}
    </li>
  );
}

// The current week, Monday to Sunday, from saved meals, workouts, and the training plan. Read-only.
// Rendered on the server; "this week" comes from the user's today (see requestClock).
export function WeekView({ result }: { result: WeekResult }) {
  if (!result.ok) return <p className="alert-danger mt-6" role="alert">{result.error}</p>;

  const { today, target, days, plan } = result;
  return (
    <>
      <ul className="card mt-6 divide-y divide-line overflow-hidden !p-0">
        {days.map((day) => <DayRow day={day} key={day.date} today={today} />)}
      </ul>

      {!target && (
        <p className="mt-4 text-muted">
          Add a saved calorie target to compare each day. <Link className="font-semibold text-ink underline" href="/start">Set up a target</Link>
        </p>
      )}

      <section className="card mt-6">
        <h2 className="section-title">This week&apos;s plan</h2>
        {plan === null ? (
          <p className="mt-3 text-muted">
            Save your experience, equipment, and training days to see your workout days here.{" "}
            <Link className="font-semibold text-ink underline" href="/workouts/plan">Set up training plan</Link>
          </p>
        ) : (
          <ul className="mt-3 grid gap-2 md:grid-cols-2 md:gap-x-6 lg:grid-cols-3">
            {plan.days.map((day) => (
              <li className="flex items-center justify-between gap-3" key={day.key}>
                <span className="font-semibold">{day.name}</span>
                <span className={day.count > 0 ? "font-semibold text-accent-text" : "text-muted"}>
                  {day.count > 0 ? `Logged ${day.count} ${day.count === 1 ? "time" : "times"}` : "Not logged yet"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
