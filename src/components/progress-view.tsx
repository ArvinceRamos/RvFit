"use client";

import { Fragment, useEffect, useId, useState } from "react";
import Link from "next/link";
import { deleteWeighInAction, loadWeightChartAction, type WeightChartResult } from "@/app/progress/actions";
import { formatSleepMinutes, type ActivityBlock } from "@/lib/activity/progress";
import { BurnedTodayCard } from "@/components/burned-today-card";
import { CheckInCard } from "@/components/check-in-card";
import { FailedBlock } from "@/components/failed-block";
import { OtherActivityCard } from "@/components/other-activity-card";
import { StepsSleepCard } from "@/components/steps-sleep-card";
import { WeighInForm } from "@/components/weigh-in-form";
import { calculationConfig } from "@/lib/calc/config";
import { checkInReady } from "@/lib/check-in";
import type { WeighInRow } from "@/lib/overview-data";
import type { KcalDay, WeekCount } from "@/lib/progress";
import { progressAnswer, type ProgressAnswer } from "@/lib/progress-answer";
import type { ChartPoint, ProgressResult } from "@/lib/progress-data";
import { formatKcal } from "@/lib/remaining-format";
import { goalPaceLabel } from "@/lib/target-options";
import { minutesSinceMidnightIn } from "@/lib/time-zone";
import { chartLayout, chartRanges, DEFAULT_CHART_RANGE, filterByRange, weightChange, type ChartRangeKey } from "@/lib/weight-chart";
import { formatLengthCm, formatWeightKg, type PreferredUnits } from "@/lib/weigh-in";
import { formatCalendarDate } from "@/lib/workouts/format";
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

function StatTile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="card !p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 metric">{value}</p>
      <p className="mt-1 text-sm text-muted">{note}</p>
    </div>
  );
}

const changeDays = 30;

// The Fit Green tile. Black text on Fit Green only. The chip compares weekly averages (see weightChange) in plain numbers, with no
// good or bad colour, because the app does not know or judge the user's goal here.
function LatestWeightTile({ history, units, now, timeZone }: { history: WeighInRow[]; units: PreferredUnits; now: number; timeZone: string }) {
  const { dateFormat } = momentFormats(timeZone);
  const latest = history.find((row) => row.weight_kg !== null);
  const points = history
    .filter((row) => row.weight_kg !== null)
    .map((row) => ({ time: new Date(row.logged_at).getTime(), value: inUnits(row.weight_kg as number, units) }));
  const change = weightChange(points, changeDays, now);
  const unit = units === "metric" ? "kg" : "lb";
  const chip = change === null
    ? null
    : Math.abs(change) < 0.05
      ? `No change in ${changeDays} days (weekly avg)`
      : `${change < 0 ? "−" : "+"}${Math.abs(change).toFixed(1)} ${unit} in ${changeDays} days (weekly avg)`;

  return (
    <div className="rounded-[22px] bg-accent p-4 text-on-accent">
      <p className="text-sm font-medium">Latest weight</p>
      <p className="mt-1 metric">{latest ? formatWeightKg(latest.weight_kg as number, units) : "—"}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
        <span>{latest ? dateFormat.format(new Date(latest.logged_at)) : "No weigh-ins yet"}</span>
        {chip && <span className="rounded-full bg-on-accent px-2.5 py-0.5 text-xs font-semibold text-accent">{chip}</span>}
      </div>
    </div>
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
    <div className="card flex items-center gap-4 !p-4">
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
        <p className="text-sm text-muted">Workouts this week</p>
        <p className="mt-1 metric">
          {week.count}
          {planned ? <span className="text-lg text-muted"> / {planned}</span> : null}
        </p>
        <p className="mt-1 text-sm text-muted">
          {failed ? "Your training days could not be loaded." : planned ? `Week of ${formatCalendarDate(week.week_start)}` : <Link className="font-semibold text-ink underline" href="/workouts/plan">Set training days</Link>}
        </p>
      </div>
    </div>
  );
}

const chartError = "Your weight chart could not be loaded. Please try again.";
const chartWidth = 640;
const chartHeight = 300;
const chartBox = { width: chartWidth, height: chartHeight, left: 56, right: 20, top: 24, bottom: 44 };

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
  const baseline = chartHeight - chartBox.bottom;
  const plotRight = chartWidth - chartBox.right;

  let body: React.ReactNode;
  if (current && !current.result.ok) {
    body = <p className="alert-danger mt-4" role="alert">{current.result.error}</p>;
  } else if (!layout) {
    body = (
      <div className="relative mt-4">
        <svg aria-hidden className="h-auto w-full opacity-40" viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
          <line className="stroke-line" strokeWidth="1" x1={chartBox.left} x2={plotRight} y1={chartBox.top} y2={chartBox.top} />
          <line className="stroke-line" strokeWidth="1" x1={chartBox.left} x2={plotRight} y1={(chartBox.top + baseline) / 2} y2={(chartBox.top + baseline) / 2} />
          <line className="stroke-edge" strokeWidth="1" x1={chartBox.left} x2={plotRight} y1={baseline} y2={baseline} />
          <polyline className="stroke-muted" fill="none" points="56,200 150,170 240,185 330,130 420,150 510,90 620,70" strokeDasharray="6 8" strokeLinecap="round" strokeWidth="3" />
        </svg>
        <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-muted">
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
      ? `M${points[0].x.toFixed(1)},${baseline} ${points.map((point) => `L${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ")} L${points[points.length - 1].x.toFixed(1)},${baseline} Z`
      : null;
    const latest = points[points.length - 1];
    const summary = shown.length === 1
      ? `Weight in ${unit}, one weigh-in on ${dateFormat.format(first)}.`
      : `Weight in ${unit}, ${shown.length} weigh-ins from ${dateFormat.format(first)} to ${dateFormat.format(last)}.`;
    body = (
      <svg aria-label={summary} className="mt-4 h-auto w-full" role="img" viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--accent)", stopOpacity: 0.45 }} />
            <stop offset="100%" style={{ stopColor: "var(--accent)", stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        <line className="stroke-line" strokeWidth="1" x1={chartBox.left} x2={plotRight} y1={chartBox.top} y2={chartBox.top} />
        <line className="stroke-line" strokeWidth="1" x1={chartBox.left} x2={plotRight} y1={(chartBox.top + baseline) / 2} y2={(chartBox.top + baseline) / 2} />
        <line className="stroke-edge" strokeWidth="1" x1={chartBox.left} x2={plotRight} y1={baseline} y2={baseline} />
        <text className="fill-muted" fontSize="16" textAnchor="end" x={chartBox.left - 8} y={chartBox.top + 5}>{layout.yMax}</text>
        <text className="fill-muted" fontSize="16" textAnchor="end" x={chartBox.left - 8} y={baseline + 5}>{layout.yMin}</text>
        <text className="fill-muted" fontSize="16" textAnchor="start" x={chartBox.left} y={chartHeight - 14}>{shortDateFormat.format(first)}</text>
        {shown.length > 1 && <text className="fill-muted" fontSize="16" textAnchor="end" x={plotRight} y={chartHeight - 14}>{shortDateFormat.format(last)}</text>}
        {area && <path d={area} fill={`url(#${gradientId})`} />}
        {points.length > 1 && <polyline className="stroke-accent-text" fill="none" points={line} strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />}
        {points.map((point, index) => (
          <circle className="fill-accent-text" cx={point.x} cy={point.y} key={index} r={index === points.length - 1 ? 6 : 3.5} />
        ))}
        <text className="fill-ink stroke-card" fontSize="16" fontWeight="600" paintOrder="stroke" strokeLinejoin="round" strokeWidth="5" textAnchor={latest.x > chartWidth - 90 ? "end" : "middle"} x={latest.x} y={latest.y - 14}>
          {shown[shown.length - 1].value.toFixed(1)} {unit}
        </text>
      </svg>
    );
  }

  return (
    <section className="card h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">Weight chart</h2>
        <div aria-label="Chart range" className="segmented text-sm" role="group">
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

// Bars for the last weeks, oldest on the left. The current week is Fit Green.
const weekdayFormat = new Intl.DateTimeFormat("en", { weekday: "short" });

// Eaten calories for the last 7 days (from the Week page, AU-64). Plain numbers, no good or bad colours,
// no streaks. A day with nothing ticked as eaten shows a dash, not 0.
const kcalTitle = "Calories, last 7 days";

function KcalStrip({ days, targetKcal }: { days: KcalDay[]; targetKcal: number | null | "error" }) {
  const most = Math.max(1, typeof targetKcal === "number" ? targetKcal : 0, ...days.map((day) => day.kcal));
  return (
    <section className="card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="section-title">{kcalTitle}</h3>
        <p className="text-sm text-muted">
          {targetKcal === "error" ? "Your target could not be loaded." : targetKcal === null ? "Meals ticked as eaten" : <>Target <span className="font-semibold text-ink">{formatKcal(targetKcal)}</span> a day</>}
        </p>
      </div>
      <ul className="mt-4 flex h-40 items-end gap-2">
        {days.map((day, index) => {
          const today = index === days.length - 1;
          const [year, month, date] = day.date.split("-").map(Number);
          const weekday = weekdayFormat.format(new Date(year, month - 1, date));
          return (
            <li className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" key={day.date}>
              <span className={`text-xs tabular-nums ${today ? "font-semibold text-ink" : "text-muted"}`}>{day.logged ? day.kcal.toLocaleString("en-US") : "—"}</span>
              <span className={`w-full rounded-t-lg ${today ? "bg-accent" : "bg-track"}`} style={{ height: `${day.logged ? Math.max(4, (day.kcal / most) * 100) : 4}px` }} />
              <span className="text-xs text-muted">{today ? "Today" : weekday}</span>
              <span className="sr-only">{formatCalendarDate(day.date)}: {day.logged ? formatKcal(day.kcal) : "nothing ticked as eaten"}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// Steps or Sleep: the 7-day average, then the last 7 dates (newest first) with that day's number or a dash.
// Plain numbers only: no goals, no good or bad colours. The average needs at least 3 days with a number.
function ActivityListCard({ title, block, format }: { title: string; block: ActivityBlock; format: (value: number) => string }) {
  const { average, days } = block;
  return (
    <section className="card h-full">
      <h3 className="section-title">{title}</h3>
      <p className="mt-3 text-sm text-muted">7-day average</p>
      {average.status === "ok" ? (
        <p className="metric">{format(average.value)}</p>
      ) : (
        <p className="mt-1 text-muted">Not enough data yet.</p>
      )}
      <ol className="mt-3 divide-y divide-line">
        {days.map((day) => (
          <li className="flex items-center justify-between gap-4 py-2 text-sm" key={day.date}>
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

function WorkoutBars({ weeks }: { weeks: WeekCount[] }) {
  const ordered = [...weeks].reverse();
  const most = Math.max(1, ...ordered.map((week) => week.count));
  return (
    <section className="card h-full">
      <h3 className="section-title">Workouts per week</h3>
      <ul className="mt-4 flex h-44 items-end gap-2">
        {ordered.map((week, index) => {
          const current = index === ordered.length - 1;
          return (
            <li className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" key={week.week_start}>
              <span className={`text-sm ${current ? "font-semibold text-ink" : "text-muted"}`}>{week.count}</span>
              <span className={`w-full rounded-t-lg ${current ? "bg-accent" : "bg-track"}`} style={{ height: `${Math.max(4, (week.count / most) * 100)}px` }} />
              <span className="text-xs text-muted">{shortWeek(week.week_start)}</span>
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
        <li className="py-3 text-sm" key={entry.key}>
          <div className="flex items-baseline justify-between gap-4">
            <h4 className="min-w-0 font-semibold">{entry.name}</h4>
            <span className={entry.first ? "shrink-0 text-right font-semibold" : "shrink-0 text-right text-muted"}>{strengthChangeText(entry, units)}</span>
          </div>
          <dl className="mt-1 grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-muted">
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
      <p className="mt-1 text-sm text-muted">{strengthListNote}{limited && ` ${strengthLimitNote}`}</p>
      <div className="mt-2"><StrengthRows entries={entries.slice(0, strengthListShown)} units={units} /></div>
      {rest.length > 0 && (
        <details className="group border-t border-line">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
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
    return <button className="mt-1 text-sm font-semibold text-danger underline" onClick={() => setAsking(true)} type="button">Delete</button>;
  }
  return (
    <div aria-label="Confirm delete" className="mt-2 grid gap-1" role="group">
      <p className="font-semibold">Delete this weigh-in?</p>
      <div className="flex gap-3">
        <button className="font-semibold text-danger underline disabled:opacity-60" disabled={busy} onClick={confirmDelete} type="button">{busy ? "Deleting…" : "Delete"}</button>
        <button className="font-semibold underline disabled:opacity-60" disabled={busy} onClick={() => { setAsking(false); setError(undefined); }} type="button">Cancel</button>
      </div>
      {error && <p className="text-danger" role="alert">{error}</p>}
    </div>
  );
}

// What the weigh-ins looked like: closed, because the chart above already tells the story.
function HistoryCard({ history, units, timeZone }: { history: WeighInRow[]; units: PreferredUnits; timeZone: string }) {
  const { dateFormat } = momentFormats(timeZone);
  return (
    <details className="card group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
        <h3 className="section-title">History</h3>
        <span className="flex items-center gap-2 text-sm text-muted">
          {history.length === 0 ? "No weigh-ins yet" : `Last ${history.length === 1 ? "weigh-in" : `${history.length} weigh-ins`}`}
          <span aria-hidden className="transition-transform group-open:rotate-90">▸</span>
        </span>
      </summary>
      {history.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No weigh-ins saved yet.</p>
      ) : (
        <ol className="mt-3 divide-y divide-line">
          {history.map((row) => {
            const measurements = [
              row.waist_cm !== null && `Waist ${formatLengthCm(row.waist_cm, units)}`,
              row.chest_cm !== null && `Chest ${formatLengthCm(row.chest_cm, units)}`,
              row.hips_cm !== null && `Hips ${formatLengthCm(row.hips_cm, units)}`,
            ].filter(Boolean);
            return (
              <li className="py-3 text-sm" key={row.id}>
                <div className="flex items-center justify-between gap-4">
                  <time dateTime={row.logged_at}>{dateFormat.format(new Date(row.logged_at))}</time>
                  <span className="font-semibold">{row.weight_kg === null ? "No weight" : formatWeightKg(row.weight_kg, units)}</span>
                </div>
                {measurements.length > 0 && <p className="mt-1 text-muted">{measurements.join(" · ")}</p>}
                <DeleteWeighInButton weighInId={row.id} />
              </li>
            );
          })}
        </ol>
      )}
    </details>
  );
}

const jumpLink = "inline-flex min-h-11 items-center text-sm font-semibold underline";

// The answer to "is it working?" (see progressAnswer), with links to the check-in card and the weigh-in form below.
function AnswerCard({ answer, goalLabel, unitsFailed, showCheckIn }: { answer: ProgressAnswer; goalLabel: string | null; unitsFailed: boolean; showCheckIn: boolean }) {
  return (
    <section aria-label="Is it working?" className="card h-full">
      {goalLabel && <p className="text-sm text-muted">Goal: <span className="font-semibold text-ink">{goalLabel}</span></p>}
      <p className="text-xl font-medium">{answer.text}</p>
      {answer.detail && <p className="mt-1 text-sm text-muted">{answer.detail}</p>}
      {unitsFailed && <p className="alert-warn mt-2">Your units could not be loaded, so weights are in kg for now.</p>}
      <p className="mt-1 flex flex-wrap gap-x-5">
        {showCheckIn && <a className={jumpLink} href="#check-in">See your check-in</a>}
        {!unitsFailed && <a className={jumpLink} href="#weigh-in">Add a weigh-in</a>}
      </p>
    </section>
  );
}

// One part of the page. A plain div: each block inside is its own section.
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4 grid gap-5">
      <h2 className="text-2xl font-medium tracking-tight">{title}</h2>
      {children}
    </div>
  );
}

// Progress leads with the answer: one sentence and the weight chart, then the check-in when it has something to say.
// The rest is grouped under Weight, Training and Activity. Each block fails alone. Rendered on the server with the
// user's today, time zone and one moment (now). Saves and deletes re-render the page from their server actions.
export function ProgressView({ result, now, timeZone }: { result: ProgressResult; now: number; timeZone: string }) {
  // After a check-in is accepted, its card stays to show the confirmation while progress reloads.
  const [keepCheckIn, setKeepCheckIn] = useState(false);

  if (!result.ok) return <p className="alert-danger mt-6" role="alert">{result.error}</p>;

  const { trend, history, weeks, plannedDays, strength, goal, pace, checkIn, chart, kcalDays, targetKcal, activity, todayActivity } = result;
  // Every weight carries its unit, so kg is still true when the saved units could not be read.
  const units = result.units === "error" ? "metric" : result.units;
  const shownCheckIn = checkIn && checkIn !== "error" && (keepCheckIn || checkInReady(checkIn)) ? checkIn : null;
  return (
    <div className="mt-6 grid gap-5 md:gap-[30px]">
      <div className="grid gap-5 md:grid-cols-3 md:gap-[30px]">
        <AnswerCard
          answer={progressAnswer({ checkIn, chart, units, now, timeZone })}
          goalLabel={goalPaceLabel(goal, pace)}
          showCheckIn={shownCheckIn !== null}
          unitsFailed={result.units === "error"}
        />
        <div className="min-w-0 md:col-span-2">
          <WeightChartCard hasWeighIns={history === "error" || history.some((row) => row.weight_kg !== null)} initialPoints={chart} now={now} timeZone={timeZone} units={units} />
        </div>
      </div>

      {shownCheckIn && <CheckInCard checkIn={shownCheckIn} className="" onSaved={() => setKeepCheckIn(true)} units={units} />}
      {checkIn === "error" && <FailedBlock as="h2" title="Target check-in" what="Your check-in" />}

      <Group title="Weight">
        <div className="grid gap-5 md:grid-cols-3 md:gap-[30px]">
          {/* A number typed in the wrong unit would be saved wrong, so without the units there is no form. */}
          {result.units === "error" ? <FailedBlock title="Add a weigh-in" what="Your units" /> : <WeighInForm preferredUnits={units} />}
          {history === "error" ? <FailedBlock title="Latest weight" what="Your latest weight" /> : <LatestWeightTile history={history} now={now} timeZone={timeZone} units={units} />}
          {trend === "error" ? <FailedBlock title="Weight trend" what="Your weight trend" /> : (
            <StatTile
              label="Weight trend"
              note={trend.status === "ok" ? `Average of ${trend.count} weigh-ins in the last ${calculationConfig.progress.trend_window_days} days` : "Not enough data yet"}
              value={trend.status === "ok" ? formatWeightKg(trend.average_kg, units) : "—"}
            />
          )}
        </div>
        {history === "error" ? <FailedBlock title="History" what="Your weigh-ins" /> : <HistoryCard history={history} timeZone={timeZone} units={units} />}
        {kcalDays === "error" ? <FailedBlock title={kcalTitle} what="Your meals" /> : <KcalStrip days={kcalDays} targetKcal={targetKcal} />}
      </Group>

      <Group title="Training">
        <div className="grid gap-5 md:grid-cols-3 md:gap-[30px]">
          {weeks === "error" ? <FailedBlock className="md:col-span-3" title="Workouts" what="Your workouts" /> : (
            <>
              <div className="md:col-span-2"><WorkoutBars weeks={weeks} /></div>
              <WorkoutsRingTile plannedDays={plannedDays} week={weeks[0]} />
            </>
          )}
        </div>
        {strength === "error" ? <FailedBlock title="Strength" what="Your strength list" /> : <StrengthCard strength={strength} units={units} />}
      </Group>

      <Group title="Activity">
        <div className="grid gap-5 md:grid-cols-2 md:gap-[30px]">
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
