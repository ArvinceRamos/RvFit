"use client";

import { Fragment, useEffect, useId, useState } from "react";
import Link from "next/link";
import { deleteWeighInAction, loadWeightChartAction, type WeightChartResult } from "@/app/progress/actions";
import { formatSleepMinutes, type ActivityBlock } from "@/lib/activity/progress";
import { BurnedTodayCard } from "@/components/burned-today-card";
import { CheckInCard } from "@/components/check-in-card";
import { FailedBlock, FailedText } from "@/components/failed-block";
import { Icon } from "@/components/icon";
import { OtherActivityCard } from "@/components/other-activity-card";
import { StepsSleepCard } from "@/components/steps-sleep-card";
import { WeighInForm } from "@/components/weigh-in-form";
import { calculationConfig } from "@/lib/calc/config";
import { checkInReady } from "@/lib/check-in";
import type { WeighInRow } from "@/lib/overview-data";
import { workoutsNote, type KcalDay, type WeekCount, type WeightTrend } from "@/lib/progress";
import { progressAnswer, type ProgressAnswer } from "@/lib/progress-answer";
import type { ChartPoint, ProgressResult } from "@/lib/progress-data";
import { formatKcal } from "@/lib/remaining-format";
import { goalPaceLabel } from "@/lib/target-options";
import { minutesSinceMidnightIn } from "@/lib/time-zone";
import { chartLayout, chartRanges, DEFAULT_CHART_RANGE, filterByRange, weightChange, type ChartRangeKey } from "@/lib/weight-chart";
import { formatLengthCm, formatWeightKg, type PreferredUnits } from "@/lib/weigh-in";
import { formatCalendarDate } from "@/lib/calendar-date";
import { strengthChangeText, strengthLimitNote, strengthListNote, strengthListShown, strengthSetText, type StrengthEntry } from "@/lib/workouts/strength";

// Weigh-in times are moments, so they are shown in the user's time zone. The server renders with the same
// zone (requestClock), so the page hydrates without a mismatch.
function momentFormats(timeZone: string) {
  return {
    dateFormat: new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone }),
    shortDateFormat: new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone }),
  };
}

const weekFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

function inUnits(weightKg: number, units: PreferredUnits): number {
  return units === "metric" ? weightKg : weightKg / calculationConfig.unit_conversions.pounds_to_kilograms;
}

// Calendar dates are plain "YYYY-MM-DD" text, so build the Date from its parts to avoid time zone shifts.
function shortWeek(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return weekFormat.format(new Date(year, month - 1, day));
}

const changeDays = 30;

// "−1.2 kg in 30 days", comparing weekly averages (see weightChange). A plain number with no good or bad colour,
// because the app does not know or judge the user's goal here.
function changeText(history: WeighInRow[], units: PreferredUnits, now: number): string | null {
  const points = history
    .filter((row) => row.weight_kg !== null)
    .map((row) => ({ time: new Date(row.logged_at).getTime(), value: inUnits(row.weight_kg as number, units) }));
  const change = weightChange(points, changeDays, now);
  if (change === null) return null;
  const unit = units === "metric" ? "kg" : "lb";
  return Math.abs(change) < 0.05
    ? `No change in ${changeDays} days (weekly avg)`
    : `${change < 0 ? "−" : "+"}${Math.abs(change).toFixed(1)} ${unit} in ${changeDays} days (weekly avg)`;
}

// The latest weigh-in and the 7-day average side by side, then every weigh-in, closed. Hidden until there is a weigh-in.
function WeightCard({ history, trend, units, now, timeZone }: { history: WeighInRow[] | "error"; trend: WeightTrend | "error"; units: PreferredUnits; now: number; timeZone: string }) {
  if (history !== "error" && trend !== "error" && history.length === 0) return null;
  const { dateFormat } = momentFormats(timeZone);
  const latest = history === "error" ? undefined : history.find((row) => row.weight_kg !== null);
  const change = history === "error" ? null : changeText(history, units, now);
  return (
    <section className="card">
      <h2 className="section-title">Your weight</h2>
      <dl className="mt-3 grid grid-cols-2 gap-4">
        <div>
          <dt className="side-note">Latest</dt>
          {history === "error" ? <dd><FailedText what="Your latest weight" /></dd> : (
            <>
              <dd className="metric">{latest ? formatWeightKg(latest.weight_kg as number, units) : "—"}</dd>
              <dd className="mt-1 side-note">{latest ? dateFormat.format(new Date(latest.logged_at)) : "No weight saved yet"}</dd>
            </>
          )}
        </div>
        <div>
          <dt className="side-note">{calculationConfig.progress.trend_window_days}-day average</dt>
          {trend === "error" ? <dd><FailedText what="Your weight trend" /></dd> : (
            <>
              <dd className="metric">{trend.status === "ok" ? formatWeightKg(trend.average_kg, units) : "—"}</dd>
              <dd className="mt-1 side-note">{trend.status === "ok" ? `From ${trend.count} weigh-ins` : "Not enough data yet"}</dd>
            </>
          )}
        </div>
      </dl>
      {change && <p className="mt-3">{change}</p>}
      {history === "error" ? <FailedText what="Your weigh-ins" /> : history.length > 0 && <History history={history} timeZone={timeZone} units={units} />}
    </section>
  );
}

// This week's workouts against the training days saved in the training plan. The ring stops at full.
function WorkoutsRingTile({ week, plannedDays }: { week: WeekCount; plannedDays: number | null | "error" }) {
  const failed = plannedDays === "error";
  const planned = failed ? null : plannedDays;
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const share = planned ? Math.min(week.count / planned, 1) : 0;

  return (
    <div className="card flex items-center gap-4">
      {planned ? (
        <svg aria-label={`${week.count} of ${planned} planned workouts this week`} className="size-16 shrink-0 -rotate-90" role="img" viewBox="0 0 64 64">
          <circle className="stroke-track" cx="32" cy="32" fill="none" r={radius} strokeWidth="7" />
          <circle
            className="stroke-accent-text"
            cx="32"
            cy="32"
            fill="none"
            r={radius}
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - share)}
            strokeLinecap="round"
            strokeWidth={share === 0 ? 0 : 7}
          />
        </svg>
      ) : null}
      <div className="min-w-0">
        <p className="side-note">Workouts this week</p>
        <p className="mt-1 metric">
          {week.count}
          {planned ? <span className="text-lg text-muted"> / {planned}</span> : null}
        </p>
        <p className="mt-1 side-note">
          {failed ? "Your training days could not be loaded." : planned ? `Week of ${formatCalendarDate(week.week_start)}` : <Link className="font-semibold text-ink underline" href="/workouts/plan">Set training days</Link>}
        </p>
      </div>
    </div>
  );
}

const chartError = "Your weight chart could not be loaded. Please try again.";
// The plot is laid out in percent and stretched to its box. The words are normal text over it, so they stay 12 px at any width.
const chartBox = { width: 100, height: 100, left: 0, right: 0, top: 0, bottom: 0 };
const chartFrame = "relative mt-4 h-52 md:h-auto md:min-h-64 md:flex-1";
// Room for the weights at the left, the latest value at the right and the dates below.
const chartPlot = "absolute bottom-7 left-8 right-16 top-2";

function ChartGrid() {
  return (
    <>
      <span aria-hidden className="absolute inset-x-0 top-0 border-t border-line" />
      <span aria-hidden className="absolute inset-x-0 top-1/2 border-t border-line" />
      <span aria-hidden className="absolute inset-x-0 bottom-0 border-t border-edge" />
    </>
  );
}

// A line chart of the recorded weigh-ins, drawn as inline SVG. Only recorded points: no smoothing, no goal line.
// Each range loads its own weigh-ins, so longer ranges are not limited to the History list. The page renders the
// first range on the server (initialPoints); a save or delete re-renders the page, so another open range loads again.
function WeightChartCard({ hasWeighIns, initialPoints, units, now, timeZone }: {
  hasWeighIns: boolean;
  initialPoints: ChartPoint[] | null;
  units: PreferredUnits;
  now: number;
  timeZone: string;
}) {
  const gradientId = useId();
  const { dateFormat, shortDateFormat } = momentFormats(timeZone);
  const [range, setRange] = useState<ChartRangeKey>(DEFAULT_CHART_RANGE);
  const [loaded, setLoaded] = useState<{ range: ChartRangeKey; source: ChartPoint[] | null; result: WeightChartResult }>();

  useEffect(() => {
    if (range === DEFAULT_CHART_RANGE) return;
    let cancelled = false;
    loadWeightChartAction(range)
      .catch((): WeightChartResult => ({ ok: false, error: chartError }))
      .then((result) => { if (!cancelled) setLoaded({ range, source: initialPoints, result }); });
    return () => { cancelled = true; };
  }, [range, initialPoints]);

  const current: { result: WeightChartResult } | undefined = range === DEFAULT_CHART_RANGE
    ? { result: initialPoints ? { ok: true, points: initialPoints } : { ok: false, error: chartError } }
    : loaded && loaded.range === range && loaded.source === initialPoints ? loaded : undefined;
  const loading = !current;
  // Weigh-ins arrive newest first. The chart runs oldest to newest.
  const recorded = (current?.result.ok ? current.result.points : [])
    .map((row) => ({ time: new Date(row.logged_at).getTime(), value: inUnits(row.weight_kg, units) }))
    .sort((a, b) => a.time - b.time);
  const days = chartRanges.find((option) => option.key === range)?.days ?? null;
  const shown = filterByRange(recorded, days, now);

  // One point makes no line, so it is laid out as two identical points and drawn as a single dot.
  const layout = shown.length === 0 ? null : chartLayout(shown.length === 1 ? [shown[0], shown[0]] : shown, chartBox);
  const unit = units === "metric" ? "kg" : "lb";

  let body: React.ReactNode;
  if (current && !current.result.ok) {
    body = <p className="alert-danger mt-4" role="alert">{current.result.error}</p>;
  } else if (!layout) {
    body = (
      <div className={chartFrame}>
        <div aria-hidden className="absolute inset-0 opacity-40">
          <ChartGrid />
          <svg className="size-full" preserveAspectRatio="none" viewBox="0 0 100 100">
            <polyline className="stroke-muted" fill="none" points="0,70 17,58 33,64 50,42 67,50 83,25 100,16" strokeDasharray="6 8" strokeLinecap="round" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
        <p className="absolute inset-0 grid place-items-center px-6 text-center text-muted">
          {loading ? "Loading your chart…" : hasWeighIns ? "No weigh-ins in this range. Try a longer one." : "Add your first weigh-in to start your chart."}
        </p>
      </div>
    );
  } else {
    const first = new Date(shown[0].time);
    const last = new Date(shown[shown.length - 1].time);
    const points = shown.length === 1 ? [layout.points[0]] : layout.points;
    const line = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
    const area = points.length > 1
      ? `M${points[0].x.toFixed(1)},100 ${points.map((point) => `L${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ")} L${points[points.length - 1].x.toFixed(1)},100 Z`
      : null;
    const latest = points[points.length - 1];
    const summary = shown.length === 1
      ? `Weight in ${unit}, one weigh-in on ${dateFormat.format(first)}.`
      : `Weight in ${unit}, ${shown.length} weigh-ins from ${dateFormat.format(first)} to ${dateFormat.format(last)}.`;
    body = (
      <div aria-label={summary} className={chartFrame} role="img">
        <div className={chartPlot}>
          <ChartGrid />
          <svg className="absolute inset-0 size-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 100 100">
            <defs>
              <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" style={{ stopColor: "var(--accent)", stopOpacity: 0.45 }} />
                <stop offset="100%" style={{ stopColor: "var(--accent)", stopOpacity: 0 }} />
              </linearGradient>
            </defs>
            {area && <path d={area} fill={`url(#${gradientId})`} />}
            {points.length > 1 && <polyline className="stroke-accent-text" fill="none" points={line} strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />}
            {/* A very short line with round ends is a dot that stays round while the plot stretches. */}
            {points.map((point, index) => (
              <path className="stroke-accent-text" d={`M${point.x.toFixed(2)},${point.y.toFixed(2)}h0.01`} key={index} strokeLinecap="round" strokeWidth={index === points.length - 1 ? 11 : 6} vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          <span className="absolute right-full top-0 -translate-y-1/2 pr-2 text-xs tabular-nums text-muted">{layout.yMax}</span>
          <span className="absolute bottom-0 right-full translate-y-1/2 pr-2 text-xs tabular-nums text-muted">{layout.yMin}</span>
          <span className="absolute left-0 top-full whitespace-nowrap pt-2 text-xs text-muted">{shortDateFormat.format(first)}</span>
          {shown.length > 1 && <span className="absolute right-0 top-full whitespace-nowrap pt-2 text-xs text-muted">{shortDateFormat.format(last)}</span>}
          {/* The latest value sits to the right of the last point, where the line never goes. A dot alone has it above. */}
          <span className={`absolute whitespace-nowrap text-xs font-semibold tabular-nums ${points.length > 1 ? "-translate-y-1/2 pl-3" : "-translate-x-1/2 -translate-y-full pb-2"}`} style={{ left: `${latest.x}%`, top: `${latest.y}%` }}>
            {shown[shown.length - 1].value.toFixed(1)} {unit}
          </span>
        </div>
      </div>
    );
  }

  return (
    <section className="card flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">Weight chart</h2>
        <div aria-label="Chart range" className="segmented" role="group">
          {chartRanges.map((option) => (
            <button
              aria-pressed={range === option.key}
              key={option.key}
              onClick={() => setRange(option.key)}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      {body}
    </section>
  );
}

const weekdayFormat = new Intl.DateTimeFormat("en", { weekday: "short" });

// Bars in both charts: today or this week is Fit Green, the ones before it a dimmer green, and an empty one a thin grey line.
const barColor = (current: boolean, empty: boolean) => (empty ? "bg-track" : current ? "bg-accent" : "bg-accent-text/60");

// Eaten calories for the last 7 days (from the Week page, AU-64) with a line at the target. Plain numbers, no good or bad
// colours, no streaks. A day with nothing ticked as eaten shows a dash, not 0. The numbers sit under the bars, clear of the line.
const kcalTitle = "Calories, last 7 days";

function KcalStrip({ days, targetKcal }: { days: KcalDay[]; targetKcal: number | null | "error" }) {
  const target = typeof targetKcal === "number" ? targetKcal : null;
  const most = Math.max(1, target ?? 0, ...days.map((day) => day.kcal));
  const anyLogged = days.some((day) => day.logged);
  return (
    <section className="card">
      <h2 className="section-title">{kcalTitle}</h2>
      <p className="mt-1 flex items-center gap-2 side-note">
        {target !== null && anyLogged && <span aria-hidden className="w-5 shrink-0 border-t-2 border-dashed border-ink" />}
        <span>{targetKcal === "error" ? "Your target could not be loaded." : target === null ? "Meals ticked as eaten" : <>Target <span className="font-semibold text-ink">{formatKcal(target)}</span> a day</>}</span>
      </p>
      {anyLogged ? (
        <div className="relative mt-4">
          {target !== null && (
            // The bars are 7rem high, so the line is placed from the top of the list.
            <span aria-hidden className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-dashed border-ink" style={{ top: `${(1 - target / most) * 7}rem` }} />
          )}
          <ul className="flex gap-2">
            {days.map((day, index) => {
              const today = index === days.length - 1;
              const [year, month, date] = day.date.split("-").map(Number);
              const weekday = weekdayFormat.format(new Date(year, month - 1, date));
              return (
                <li className="min-w-0 flex-1 text-center text-xs" key={day.date}>
                  <span className="flex h-28 items-end">
                    <span className={`w-full rounded-t-lg ${barColor(today, !day.logged)}`} style={{ height: day.logged ? `max(4px, ${(day.kcal / most) * 100}%)` : "2px" }} />
                  </span>
                  <span className="mt-2 block font-semibold tabular-nums">{day.logged ? day.kcal.toLocaleString("en-US") : "—"}</span>
                  <span className={`block ${today ? "font-semibold text-ink" : "text-muted"}`}>{today ? "Today" : weekday}</span>
                  <span className="sr-only">{formatCalendarDate(day.date)}: {day.logged ? formatKcal(day.kcal) : "nothing ticked as eaten"}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="mt-3 text-muted">Tick a meal as eaten and your days show here.</p>
      )}
    </section>
  );
}

// Steps or Sleep: the 7-day average, then the last 7 dates (newest first) with that day's number or a dash.
// Hidden when all 7 days are empty. Plain numbers only: no goals, no good or bad colours. The average needs at least 3 days with a number.
function ActivityListCard({ title, block, format }: { title: string; block: ActivityBlock; format: (value: number) => string }) {
  const { average, days } = block;
  if (days.every((day) => day.value === null)) return null;
  return (
    <section className="card h-full">
      <h3 className="section-title">{title}</h3>
      <p className="mt-3 side-note">7-day average</p>
      {average.status === "ok" ? (
        <p className="metric">{format(average.value)}</p>
      ) : (
        <p className="mt-1 text-muted">Not enough data yet.</p>
      )}
      <ol className="mt-3 divide-y divide-line">
        {days.map((day) => (
          <li className="flex items-center justify-between gap-4 py-2" key={day.date}>
            <time dateTime={day.date}>{formatCalendarDate(day.date)}</time>
            <span className={day.value === null ? "text-muted" : "font-semibold"}>
              {day.value === null ? "—" : format(day.value)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// Hidden until a workout is logged in one of the weeks: "Workouts this week" already says 0.
function WorkoutBars({ weeks }: { weeks: WeekCount[] }) {
  const ordered = [...weeks].reverse();
  const most = Math.max(1, ...ordered.map((week) => week.count));
  if (weeks.every((week) => week.count === 0)) return null;
  return (
    <section className="card h-full md:col-span-2">
      <h3 className="section-title">Workouts per week</h3>
      <ul className="mt-4 flex h-44 items-end gap-2">
        {ordered.map((week, index) => {
          const current = index === ordered.length - 1;
          return (
            <li className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" key={week.week_start}>
              <span className={`text-xs ${current ? "font-semibold text-ink" : "text-muted"}`}>{week.count}</span>
              <span className={`w-full rounded-t-lg ${barColor(current, week.count === 0)}`} style={{ height: week.count === 0 ? "2px" : `${(week.count / most) * 100}px` }} />
              {/* On a phone every second week, ending with this one: eight dates do not fit side by side. */}
              <span className={`whitespace-nowrap text-xs text-muted ${(ordered.length - index) % 2 === 1 ? "" : "invisible sm:visible"}`}>{shortWeek(week.week_start)}</span>
              <span className="sr-only">Week of {formatCalendarDate(week.week_start)}: {week.count} {week.count === 1 ? "workout" : "workouts"}{current ? " (this week)" : ""}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function StrengthRows({ entries, units }: { entries: StrengthEntry[]; units: PreferredUnits }) {
  return (
    <ul className="divide-y divide-line">
      {entries.map((entry) => (
        <li className="py-3" key={entry.key}>
          <div className="flex items-baseline justify-between gap-4">
            <h4 className="min-w-0 font-semibold">{entry.name}</h4>
            <span className={entry.first ? "shrink-0 text-right font-semibold" : "shrink-0 text-right text-muted"}>{strengthChangeText(entry, units)}</span>
          </div>
          <dl className="mt-1 grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-2 gap-y-1 side-note">
            {([["First", entry.first], ["Latest", entry.latest]] as const).map(([label, best]) => best && (
              <Fragment key={label}>
                <dt>{label}</dt>
                <dd><span className="text-ink">{strengthSetText(entry, best.set, units)}</span> · <time dateTime={best.performedOn}>{formatCalendarDate(best.performedOn)}</time></dd>
              </Fragment>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}

// Each logged exercise, first and latest best set. Plain numbers: no scores, no good or bad colours. Hidden until a workout is logged.
function StrengthCard({ strength, units }: { strength: { entries: StrengthEntry[]; limited: boolean }; units: PreferredUnits }) {
  const { entries, limited } = strength;
  if (entries.length === 0) return null;
  const rest = entries.slice(strengthListShown);
  return (
    <section className="card">
      <h3 className="section-title">Strength</h3>
      <p className="mt-1 side-note">{strengthListNote}{limited && ` ${strengthLimitNote}`}</p>
      <div className="mt-2"><StrengthRows entries={entries.slice(0, strengthListShown)} units={units} /></div>
      {rest.length > 0 && (
        <details className="group border-t border-line">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
            {rest.length} more {rest.length === 1 ? "exercise" : "exercises"}
            <span aria-hidden className="transition-transform group-open:rotate-90">▸</span>
          </summary>
          <StrengthRows entries={rest} units={units} />
        </details>
      )}
    </section>
  );
}

// Asks once inline before deleting. There is no undo. The action re-renders the page without the weigh-in.
function DeleteWeighInButton({ weighInId }: { weighInId: string }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function confirmDelete() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const result = await deleteWeighInAction(weighInId).catch(() => ({ ok: false as const, error: "The weigh-in could not be deleted. Please try again." }));
    if (!result.ok) {
      setBusy(false);
      setError(result.error);
    }
  }

  if (!asking) {
    return <button aria-label="Delete" className="btn-icon btn-icon-danger -mr-3" onClick={() => setAsking(true)} title="Delete" type="button"><Icon className="size-5" name="delete" /></button>;
  }
  return (
    <div aria-label="Confirm delete" className="grid justify-items-end gap-1" role="group">
      <p className="font-semibold">Delete this weigh-in?</p>
      <div className="flex gap-2">
        <button className="btn-danger-outline btn-sm" disabled={busy} onClick={confirmDelete} type="button">{busy ? "Deleting…" : "Delete"}</button>
        <button className="btn-ghost btn-sm" disabled={busy} onClick={() => { setAsking(false); setError(undefined); }} type="button">Cancel</button>
      </div>
      {error && <p className="text-danger" role="alert">{error}</p>}
    </div>
  );
}

// Every weigh-in on its own row: closed, because the chart above already tells the story.
function History({ history, units, timeZone }: { history: WeighInRow[]; units: PreferredUnits; timeZone: string }) {
  const { dateFormat } = momentFormats(timeZone);
  return (
    <details className="group mt-3 border-t border-line pt-2">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
        <h3 className="font-semibold">History</h3>
        <span className="flex items-center gap-2 side-note">
          {`Last ${history.length === 1 ? "weigh-in" : `${history.length} weigh-ins`}`}
          <Icon className="size-5 transition-transform group-open:rotate-90" name="chevron-right" />
        </span>
      </summary>
        <ol className="mt-1 divide-y divide-line">
          {history.map((row) => {
            const measurements = [
              row.waist_cm !== null && `Waist ${formatLengthCm(row.waist_cm, units)}`,
              row.chest_cm !== null && `Chest ${formatLengthCm(row.chest_cm, units)}`,
              row.hips_cm !== null && `Hips ${formatLengthCm(row.hips_cm, units)}`,
            ].filter(Boolean);
            return (
              <li className="py-1" key={row.id}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <time className="mr-auto" dateTime={row.logged_at}>{dateFormat.format(new Date(row.logged_at))}</time>
                  <span className="font-semibold">{row.weight_kg === null ? "No weight" : formatWeightKg(row.weight_kg, units)}</span>
                  <DeleteWeighInButton weighInId={row.id} />
                </div>
                {measurements.length > 0 && <p className="side-note pb-2">{measurements.join(" · ")}</p>}
              </li>
            );
          })}
        </ol>
    </details>
  );
}

// The answer to "is it working?" (see progressAnswer), with a link to the check-in card when there is one.
function AnswerCard({ answer, goalLabel, unitsFailed, showCheckIn }: { answer: ProgressAnswer; goalLabel: string | null; unitsFailed: boolean; showCheckIn: boolean }) {
  return (
    <section aria-label="Is it working?" className="card h-full">
      {goalLabel && <p className="side-note">Goal: <span className="font-semibold text-ink">{goalLabel}</span></p>}
      <p className="text-xl font-medium">{answer.text}</p>
      {answer.detail && <p className="mt-1 text-muted">{answer.detail}</p>}
      {unitsFailed && <p className="alert-warn mt-2">Your units could not be loaded, so weights are in kg for now.</p>}
      {showCheckIn && <p className="mt-3"><a className="btn-secondary" href="#check-in">See your check-in</a></p>}
    </section>
  );
}

// A closed part of the page: a row that opens the cards under it. It starts open when one of its reads failed, so a
// failure is never hidden behind a closed row.
function Group({ title, note, failed, children }: { title: string; note: string; failed: boolean; children: React.ReactNode }) {
  return (
    <details className="group/part" open={failed}>
      <summary className="card flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 !py-3 [&::-webkit-details-marker]:hidden">
        <h2 className="section-title">{title}</h2>
        <span className="flex items-center gap-2 text-right side-note">
          {note}
          <Icon className="size-5 shrink-0 transition-transform group-open/part:rotate-90" name="chevron-right" />
        </span>
      </summary>
      <div className="card-grid mt-4 md:mt-6">{children}</div>
    </details>
  );
}

// Progress leads with the answer, the weight chart and the weigh-in form, whose button is the only main one on the page.
// Then the check-in when it has something to say, the weight numbers and the week's calories. Training and Activity are
// closed. Each block fails alone, and a list with nothing in it is left out. Rendered on the server with the user's today,
// time zone and one moment (now). Saves and deletes re-render the page from their server actions.
export function ProgressView({ result, now, timeZone }: { result: ProgressResult; now: number; timeZone: string }) {
  // After a check-in is accepted, its card stays to show the confirmation while progress reloads.
  const [keepCheckIn, setKeepCheckIn] = useState(false);

  if (!result.ok) return <p className="alert-danger mt-6" role="alert">{result.error}</p>;

  const { trend, history, weeks, plannedDays, strength, goal, pace, checkIn, chart, kcalDays, targetKcal, activity, todayActivity } = result;
  // Every weight carries its unit, so kg is still true when the saved units could not be read.
  const units = result.units === "error" ? "metric" : result.units;
  const shownCheckIn = checkIn && checkIn !== "error" && (keepCheckIn || checkInReady(checkIn)) ? checkIn : null;
  return (
    <div className="mt-6 card-grid">
      {/* On a computer the chart fills the height of the two cards at its left. */}
      <div className="card-grid md:grid-cols-3 md:grid-rows-[auto_1fr]">
        <AnswerCard
          answer={progressAnswer({ checkIn, chart, units, now, timeZone })}
          goalLabel={goalPaceLabel(goal, pace)}
          showCheckIn={shownCheckIn !== null}
          unitsFailed={result.units === "error"}
        />
        <div className="min-w-0 md:col-span-2 md:row-span-2">
          <WeightChartCard hasWeighIns={history === "error" || history.some((row) => row.weight_kg !== null)} initialPoints={chart} now={now} timeZone={timeZone} units={units} />
        </div>
        {/* A number typed in the wrong unit would be saved wrong, so without the units there is no form. */}
        {result.units === "error" ? <FailedBlock as="h2" title="Add a weigh-in" what="Your units" /> : <WeighInForm preferredUnits={units} />}
      </div>

      {shownCheckIn && <CheckInCard checkIn={shownCheckIn} className="" onSaved={() => setKeepCheckIn(true)} units={units} />}
      {checkIn === "error" && <FailedBlock as="h2" title="Target check-in" what="Your check-in" />}

      <div className="card-grid md:grid-cols-2 md:[&>:only-child]:col-span-2">
        <WeightCard history={history} now={now} timeZone={timeZone} trend={trend} units={units} />
        {kcalDays === "error" ? <FailedBlock as="h2" title={kcalTitle} what="Your meals" /> : <KcalStrip days={kcalDays} targetKcal={targetKcal} />}
      </div>

      <Group
        failed={weeks === "error" || plannedDays === "error" || strength === "error"}
        note={weeks === "error" ? "Could not be loaded" : workoutsNote(weeks[0].count, plannedDays)}
        title="Training"
      >
        {weeks === "error" ? <FailedBlock title="Workouts" what="Your workouts" /> : (
          <div className="card-grid md:grid-cols-3 md:[&>:only-child]:col-span-3">
            <WorkoutBars weeks={weeks} />
            <WorkoutsRingTile plannedDays={plannedDays} week={weeks[0]} />
          </div>
        )}
        {strength === "error" ? <FailedBlock title="Strength" what="Your strength list" /> : <StrengthCard strength={strength} units={units} />}
      </Group>

      <Group
        failed={activity === "error" || Object.values(todayActivity).includes("error")}
        note="Steps, sleep, burned"
        title="Activity"
      >
        <div className="card-grid md:grid-cols-2">
          {activity === "error" ? <FailedBlock className="md:col-span-2" title="Steps and sleep, last 7 days" what="Your steps and sleep" /> : (
            <>
              <ActivityListCard block={activity.steps} format={(value) => value.toLocaleString("en-US")} title="Steps" />
              <ActivityListCard block={activity.sleep} format={formatSleepMinutes} title="Sleep" />
            </>
          )}
          {/* For information only: burned calories never change the target or what is left. */}
          {todayActivity.burn === "error"
            ? <FailedBlock title="Burned today (estimate)" what="Your burned calories" />
            : <BurnedTodayCard burn={todayActivity.burn} serverMinutes={minutesSinceMidnightIn(timeZone, new Date(now))} />}
          {/* Without today's saved numbers an empty form would look as if nothing was saved. */}
          {todayActivity.daily === "error"
            ? <FailedBlock title="Steps and sleep" what="Today's steps and sleep" />
            : <StepsSleepCard sleepMinutes={todayActivity.daily.sleep_minutes} steps={todayActivity.daily.steps} />}
          <OtherActivityCard className="md:col-span-2" entries={todayActivity.entries} />
        </div>
      </Group>
    </div>
  );
}
