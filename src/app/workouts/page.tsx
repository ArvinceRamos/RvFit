import Link from "next/link";
import { AuthFrame } from "@/components/auth-frame";
import { Icon } from "@/components/icon";
import { SwapControl } from "@/components/swap-control";
import { requestClock } from "@/lib/request-clock";
import { requireUser } from "@/lib/supabase/auth";
import { weekStart } from "@/lib/week";
import { formatCalendarDate } from "@/lib/calendar-date";
import { choiceLabel, planSummary, restText, schemeText } from "@/lib/workouts/format";
import type { EarlierLog } from "@/lib/workouts/progression";
import { bestSetText } from "@/lib/workouts/strength";
import { orderSwaps } from "@/lib/workouts/swaps";
import { nextWorkout, restUntil } from "@/lib/workouts/next-up";
import { scheduleSummary, weekdayByDayKey } from "@/lib/workouts/schedule";
import { applySwaps, resolveTemplate, resolveTemplateByKey, swapOptions } from "@/lib/workouts/templates";

const recentWorkoutLimit = 10;
// A new workout opens its finish screen instead.
const savedNotices: Record<string, string> = { updated: "Workout updated.", deleted: "Workout deleted." };

function dayName(templateKey: string, dayKey: string): string {
  return resolveTemplateByKey(templateKey)?.days.find((day) => day.key === dayKey)?.name ?? dayKey;
}

export default async function WorkoutsPage({ searchParams }: PageProps<"/workouts">) {
  const [{ supabase }, { today }] = await Promise.all([requireUser(), requestClock()]);
  // Set by the log form after a save or a delete, so the user sees it worked.
  const savedParam = (await searchParams).saved;
  const savedNotice = typeof savedParam === "string" ? savedNotices[savedParam] : undefined;

  const [{ data: saved, error }, { data: recent, error: recentError }, { data: weekLogs }, { data: profile }] = await Promise.all([
    supabase.from("user_preferences").select("experience, equipment, training_days").maybeSingle(),
    supabase
      .from("workout_logs")
      .select("id, template_key, day_key, performed_on, workout_log_sets(exercise_key, set_number, reps, seconds, weight_kg)")
      .order("performed_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(recentWorkoutLimit),
    // This week's logs, for "Next up". If they cannot be read, the badge is simply left out.
    supabase.from("workout_logs").select("template_key, day_key").gte("performed_on", weekStart(today)).lte("performed_on", today),
    supabase.from("profiles").select("preferred_units").maybeSingle(),
  ]);
  const units = profile?.preferred_units === "imperial" ? "imperial" : "metric";

  // Never guess level, equipment, or days. A saved row that no longer fits any template is treated as not set.
  const defaultTemplate = saved ? resolveTemplate(saved.experience, saved.training_days, saved.equipment) : null;

  const { data: savedSwaps, error: swapsError } = defaultTemplate
    ? await supabase
        .from("user_exercise_swaps")
        .select("slot_key, exercise_key, updated_at")
        .eq("template_key", defaultTemplate.key)
    : { data: null, error: null };

  const template = defaultTemplate ? applySwaps(defaultTemplate, orderSwaps(savedSwaps ?? [])) : null;
  // The same rule as Today's Workout card: the first plan day not logged this week.
  const nextUp = defaultTemplate && saved && weekLogs
    ? nextWorkout(
        defaultTemplate.days,
        saved.training_days,
        weekLogs.filter((log) => log.template_key === defaultTemplate.key).map((log) => log.day_key),
      )
    : null;
  // On a rest day the workout can wait, as on Today.
  const restDay = restUntil(nextUp, today);
  // The one workout shown open. If this week's logs could not be read, that is the plan's first day.
  const openDayKey = nextUp?.status === "next" ? nextUp.dayKey : nextUp ? null : (template?.days[0]?.key ?? null);
  const suggestedWeek = template ? scheduleSummary(template.days) : null;
  const weekdayByDay = weekdayByDayKey(template?.days ?? []);
  const defaultExerciseBySlot = new Map(
    defaultTemplate?.days.flatMap((day) => day.slots.map((slot) => [slot.key, slot.exercise.key] as const)),
  );

  type PlanDay = NonNullable<typeof template>["days"][number];
  const dayTitle = (day: PlanDay) => (
    <>
      {weekdayByDay.has(day.key) && <span className="side-note">{weekdayByDay.get(day.key)}</span>}
      {day.name}
    </>
  );
  const exercises = (day: PlanDay) => template && (
    <ul className="mt-3 grid gap-x-8 gap-y-4 md:grid-cols-2 lg:grid-cols-1">
      {day.slots.map((slot) => {
        const defaultKey = defaultExerciseBySlot.get(slot.key);
        return (
          <li key={slot.key}>
            <SwapControl
              choices={swapOptions(template, slot.key)
                .filter((option) => option.key !== defaultKey)
                .map((option) => ({ key: option.key, label: choiceLabel(option) }))}
              exerciseName={slot.exercise.name}
              isSwapped={slot.exercise.key !== defaultKey}
              slotKey={slot.key}
              templateKey={template.key}
            >
              <p className="font-semibold">{slot.exercise.name}</p>
              <p className="text-muted">{schemeText(slot.scheme, slot.exercise)} · {restText(slot.scheme)}</p>
              {slot.exercise.cue && <p className="mt-1 side-note italic"><span className="sr-only">Form tip: </span>{slot.exercise.cue}</p>}
            </SwapControl>
          </li>
        );
      })}
    </ul>
  );
  const openDay = template?.days.find((day) => day.key === openDayKey);
  const otherDays = template?.days.filter((day) => day.key !== openDayKey) ?? [];

  const dayList = otherDays.length > 0 && (
    <ul className="card-grid">
      {otherDays.map((day) => (
        <li key={day.key}>
          <details className="card group !py-0">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
              <span className="flex flex-wrap items-baseline gap-x-2 text-lg font-medium">{dayTitle(day)}</span>
              <span className="flex shrink-0 items-center gap-2 side-note">
                {day.slots.length} exercises
                <Icon className="size-4 transition-transform group-open:rotate-90" name="chevron-right" />
              </span>
            </summary>
            <div className="pb-4">
              <Link className="btn-secondary btn-sm" href={`/workouts/log/new?day=${day.key}`}>Log this workout</Link>
              {exercises(day)}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
  const recentWorkouts = (
    <section className="card">
      <h2 className="section-title">Recent workouts</h2>
      {recentError ? (
        <p className="alert-danger mt-3" role="alert">Your recent workouts could not be loaded. Please try again.</p>
      ) : !recent || recent.length === 0 ? (
        <p className="mt-3 text-muted">No workouts logged yet.</p>
      ) : (
        <ul className="mt-1 divide-y divide-line">
          {recent.map((log) => {
            const sets = log.workout_log_sets as EarlierLog["workout_log_sets"];
            const best = bestSetText(sets, units);
            const name = dayName(log.template_key, log.day_key);
            const date = formatCalendarDate(log.performed_on);
            return (
              <li className="flex items-center justify-between gap-3 py-3 last:pb-0" key={log.id}>
                <div className="min-w-0">
                  <p className="font-semibold">{name}</p>
                  {best && <p className="side-note !text-ink">Best set: {best}</p>}
                  <p className="side-note">{date} · {sets.length} {sets.length === 1 ? "set" : "sets"}</p>
                </div>
                <Link aria-label={`Edit ${name}, ${date}`} className="btn-icon -mr-3" href={`/workouts/log/${log.id}`} title="Edit"><Icon className="size-5" name="edit" /></Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  return (
    <AuthFrame showNav>
      <div className="flex items-center justify-between gap-4">
        <h1 className="page-title">Train</h1>
        {template && <Link className="btn-secondary" href="/workouts/plan">Change plan</Link>}
      </div>
      {savedNotice && (
        <p className="alert-success mt-4" role="status">
          {savedNotice}
          {savedParam !== "deleted" && <> <Link className="font-semibold underline" href="/progress">See your progress</Link></>}
        </p>
      )}

      {template && !error && !swapsError && (
        <>
          <p className="mt-3 side-note">
            {planSummary(template.level, template.days.length, template.equipment)}
            {nextUp && <> · {nextUp.done} of {nextUp.planned} done this week</>}
          </p>
          {suggestedWeek && <p className="mt-1 side-note">{suggestedWeek}</p>}
          {nextUp?.status === "done" && <p className="mt-6 font-semibold">All {nextUp.planned} workouts are done this week.</p>}
        </>
      )}

      {/* Two columns on a computer: the plan, then the workouts already done. */}
      <div className="mt-6 card-grid items-start lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {error || swapsError ? (
          <p className="alert-danger" role="alert">Your workout plan could not be loaded. Please try again.</p>
        ) : !template ? (
          <div className="grid gap-3">
            <p className="text-muted">Save your experience, equipment, and training days to see your workout plan.</p>
            <Link className="btn-primary w-fit" href="/workouts/plan">Set up training plan</Link>
          </div>
        ) : openDay ? (
          <section className="card">
            {restDay && <p className="mb-3 text-muted">Today is a rest day. This one is for {restDay}.</p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="section-title flex items-center gap-2">
                {dayTitle(openDay)}
                {nextUp && <span className="badge">Next up</span>}
              </h2>
              <Link className={restDay ? "btn-secondary" : "btn-primary"} href={`/workouts/log/new?day=${openDay.key}`}>
                {restDay ? "Train today instead" : "Log this workout"}
              </Link>
            </div>
            {exercises(openDay)}
          </section>
        ) : dayList}
        <div className="card-grid">
          {openDay && dayList}
          {recentWorkouts}
        </div>
      </div>
    </AuthFrame>
  );
}
