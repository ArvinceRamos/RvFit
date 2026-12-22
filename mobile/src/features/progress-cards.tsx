import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import Svg, { Circle, Defs, Line, LinearGradient, Path, Polyline, Stop, Text as SvgText } from "react-native-svg";
import type { ActivityBlock } from "@/lib/activity/progress";
import { calculationConfig } from "@/lib/calc/config";
import type { WeighInRow } from "@/lib/overview-data";
import type { KcalDay, WeekCount, WeightTrend } from "@/lib/progress";
import type { ProgressAnswer } from "@/lib/progress-answer";
import type { ChartPoint } from "@/lib/progress-data";
import { formatKcal } from "@/lib/remaining-format";
import { chartLayout, chartRanges, DEFAULT_CHART_RANGE, filterByRange, weightChange, type ChartRangeKey } from "@/lib/weight-chart";
import { formatLengthCm, formatWeightKg, type PreferredUnits, type WeighInFields } from "@/lib/weigh-in";
import { formatCalendarDate } from "@/lib/calendar-date";
import { strengthChangeText, strengthLimitNote, strengthListNote, strengthListShown, strengthSetText, type StrengthEntry } from "@/lib/workouts/strength";
import { Icon } from "~/components/icon";
import { Alert, Button, Card, IconButton, NumberField, Row, Segmented, Stack, Txt } from "~/components/ui";
import { FailedText } from "~/features/failed-block";
import { confirmAction, useAction } from "~/lib/actions";
import { fonts } from "~/theme/tokens";
import { saveWeighIn } from "~/services/account";
import { deleteWeighIn, fetchWeightChart } from "~/services/profile";
import { useTheme } from "~/theme/theme";

// Pieces of the Progress screen (web: src/components/progress-view.tsx and weigh-in-form.tsx).

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });
const shortDateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
const weekdayFormat = new Intl.DateTimeFormat("en", { weekday: "short" });

function inUnits(weightKg: number, units: PreferredUnits): number {
  return units === "metric" ? weightKg : weightKg / calculationConfig.unit_conversions.pounds_to_kilograms;
}

function plainDate(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

// A line that opens what is under it (web: <details>). Closed at first.
export function Fold({ title, note, children }: { title: ReactNode; note?: string; children: ReactNode }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <Stack gap={8}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}>
        <View style={{ flex: 1 }}>{title}</View>
        {note ? <Txt tone="muted" variant="small">{note}</Txt> : null}
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}><Icon color={colors.muted} name="chevron-right" /></View>
      </Pressable>
      {open ? children : null}
    </Stack>
  );
}

// The answer to "is it working?" (see progressAnswer), with a link to the check-in card when there is one.
export function AnswerCard({ answer, goalLabel, unitsFailed, onCheckIn }: { answer: ProgressAnswer; goalLabel: string | null; unitsFailed: boolean; onCheckIn?: () => void }) {
  return (
    <Card>
      <Stack gap={4}>
        {goalLabel ? <Txt tone="muted" variant="small">Goal: <Txt variant="small" weight="semibold">{goalLabel}</Txt></Txt> : null}
        <Txt variant="section">{answer.text}</Txt>
        {answer.detail ? <Txt tone="muted">{answer.detail}</Txt> : null}
        {unitsFailed ? <Alert tone="warn">Your units could not be loaded, so weights are in kg for now.</Alert> : null}
        {onCheckIn ? <Button onPress={onCheckIn} style={{ marginTop: 8 }} variant="secondary">See your check-in</Button> : null}
      </Stack>
    </Card>
  );
}

const emptyFields: WeighInFields = { weight: "", waist: "", chest: "", hips: "" };

export function WeighInForm({ preferredUnits }: { preferredUnits: PreferredUnits }) {
  const [fields, setFields] = useState<WeighInFields>(emptyFields);
  const [message, setMessage] = useState<string>();
  const save = useAction(saveWeighIn, "Your weigh-in could not be saved. Please try again.");
  const weightUnit = preferredUnits === "metric" ? "kg" : "lb";
  const lengthUnit = preferredUnits === "metric" ? "cm" : "in";
  const update = (name: keyof WeighInFields) => (value: string) => setFields((current) => ({ ...current, [name]: value }));

  async function submit() {
    setMessage(undefined);
    const result = await save.run(fields, preferredUnits);
    if (!result.ok) return setMessage(result.error);
    setFields(emptyFields);
    setMessage("Weigh-in saved.");
  }

  return (
    <Card>
      <Stack gap={12}>
        <Txt variant="section">Add a weigh-in</Txt>
        <NumberField label={`Weight (${weightUnit})`} onChangeText={update("weight")} value={fields.weight} />
        <Fold title={<Txt variant="label">Body measurements (optional)</Txt>}>
          <Row align="flex-start" gap={12}>
            <NumberField label={`Waist (${lengthUnit})`} onChangeText={update("waist")} style={{ flex: 1 }} value={fields.waist} />
            <NumberField label={`Chest (${lengthUnit})`} onChangeText={update("chest")} style={{ flex: 1 }} value={fields.chest} />
            <NumberField label={`Hips (${lengthUnit})`} onChangeText={update("hips")} style={{ flex: 1 }} value={fields.hips} />
          </Row>
        </Fold>
        {message ? <Alert tone={message === "Weigh-in saved." ? "success" : "danger"}>{message}</Alert> : null}
        <Button loading={save.pending} loadingText="Saving…" onPress={submit}>Save weigh-in</Button>
      </Stack>
    </Card>
  );
}

const changeDays = 30;

// "−1.2 kg in 30 days", comparing weekly averages. A plain number with no good or bad colour.
function changeText(history: WeighInRow[], units: PreferredUnits, now: number): string | null {
  const points = history.filter((row) => row.weight_kg !== null).map((row) => ({ time: new Date(row.logged_at).getTime(), value: inUnits(row.weight_kg as number, units) }));
  const change = weightChange(points, changeDays, now);
  if (change === null) return null;
  const unit = units === "metric" ? "kg" : "lb";
  return Math.abs(change) < 0.05 ? `No change in ${changeDays} days (weekly avg)` : `${change < 0 ? "−" : "+"}${Math.abs(change).toFixed(1)} ${unit} in ${changeDays} days (weekly avg)`;
}

function WeightNumber({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <>
      <Txt tone="muted" variant="small">{label}</Txt>
      <Txt variant="metric">{value}</Txt>
      <Txt tone="muted" variant="small">{note}</Txt>
    </>
  );
}

// The latest weigh-in and the 7-day average side by side, then every weigh-in, closed. Hidden until there is a weigh-in.
export function WeightCard({ history, trend, units, now }: { history: WeighInRow[] | "error"; trend: WeightTrend | "error"; units: PreferredUnits; now: number }) {
  const { colors } = useTheme();
  if (history !== "error" && trend !== "error" && history.length === 0) return null;
  const latest = history === "error" ? undefined : history.find((row) => row.weight_kg !== null);
  const change = history === "error" ? null : changeText(history, units, now);
  return (
    <Card>
      <Stack gap={12}>
        <Txt variant="section">Your weight</Txt>
        <Row align="flex-start" gap={16}>
          <Stack gap={4} style={{ flex: 1 }}>
            {history === "error" ? <FailedText what="Your latest weight" /> : (
              <WeightNumber label="Latest" note={latest ? dateFormat.format(new Date(latest.logged_at)) : "No weight saved yet"} value={latest ? formatWeightKg(latest.weight_kg as number, units) : "—"} />
            )}
          </Stack>
          <Stack gap={4} style={{ flex: 1 }}>
            {trend === "error" ? <FailedText what="Your weight trend" /> : (
              <WeightNumber label={`${calculationConfig.progress.trend_window_days}-day average`} note={trend.status === "ok" ? `From ${trend.count} weigh-ins` : "Not enough data yet"} value={trend.status === "ok" ? formatWeightKg(trend.average_kg, units) : "—"} />
            )}
          </Stack>
        </Row>
        {change ? <Txt>{change}</Txt> : null}
        {history === "error" ? <FailedText what="Your weigh-ins" /> : history.length > 0 ? (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8 }}>
            <History history={history} units={units} />
          </View>
        ) : null}
      </Stack>
    </Card>
  );
}

const chartError = "Your weight chart could not be loaded. Please try again.";
const chartHeight = 208;
// Room for the weights at the left, the latest value at the right and the dates below.
const chartEdges = { left: 32, right: 64, top: 8, bottom: 28 };

// Recorded weigh-ins only: no smoothing, no goal line. Each range loads its own weigh-ins.
export function WeightChartCard({ hasWeighIns, initialPoints, units, now }: { hasWeighIns: boolean; initialPoints: ChartPoint[] | null; units: PreferredUnits; now: number }) {
  const { colors } = useTheme();
  const [range, setRange] = useState<ChartRangeKey>(DEFAULT_CHART_RANGE);
  // The chart is drawn at its real width, so its words are really 12 px. 0 until the first layout.
  const [chartWidth, setChartWidth] = useState(0);
  const chartBox = { width: chartWidth, height: chartHeight, ...chartEdges };
  const other = useQuery({ queryKey: ["progress", "chart", range], queryFn: () => fetchWeightChart(range), enabled: range !== DEFAULT_CHART_RANGE });
  const result = range === DEFAULT_CHART_RANGE
    ? initialPoints ? { ok: true as const, points: initialPoints } : { ok: false as const, error: chartError }
    : other.data ?? (other.isError ? { ok: false as const, error: chartError } : undefined);
  const loading = result === undefined;
  // Weigh-ins arrive newest first. The chart runs oldest to newest.
  const recorded = (result?.ok ? result.points : []).map((row) => ({ time: new Date(row.logged_at).getTime(), value: inUnits(row.weight_kg, units) })).sort((a, b) => a.time - b.time);
  const days = chartRanges.find((option) => option.key === range)?.days ?? null;
  const shown = filterByRange(recorded, days, now);
  // One point makes no line, so it is laid out as two identical points and drawn as a single dot.
  const layout = shown.length === 0 ? null : chartLayout(shown.length === 1 ? [shown[0], shown[0]] : shown, chartBox);
  const unit = units === "metric" ? "kg" : "lb";
  const baseline = chartHeight - chartBox.bottom;
  const plotRight = chartWidth - chartBox.right;
  const grid = (
    <>
      <Line stroke={colors.line} strokeWidth={1} x1={chartBox.left} x2={plotRight} y1={chartBox.top} y2={chartBox.top} />
      <Line stroke={colors.line} strokeWidth={1} x1={chartBox.left} x2={plotRight} y1={(chartBox.top + baseline) / 2} y2={(chartBox.top + baseline) / 2} />
      <Line stroke={colors.edge} strokeWidth={1} x1={chartBox.left} x2={plotRight} y1={baseline} y2={baseline} />
    </>
  );

  let body: React.ReactNode;
  if (result && !result.ok) {
    body = <Alert tone="danger">{result.error}</Alert>;
  } else if (!layout) {
    body = (
      <View style={{ height: chartHeight }}>
        <Svg accessibilityElementsHidden height={chartHeight} importantForAccessibility="no-hide-descendants" style={{ opacity: 0.4 }} width={chartWidth}>
          {grid}
          <Polyline fill="none" points={[70, 58, 64, 42, 50, 25, 16].map((y, index) => `${chartEdges.left + (index / 6) * Math.max(0, plotRight - chartEdges.left)},${(y / 100) * baseline}`).join(" ")} stroke={colors.muted} strokeDasharray="6 8" strokeLinecap="round" strokeWidth={2} />
        </Svg>
        <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 }}>
          <Txt center tone="muted">{loading ? "Loading your chart…" : hasWeighIns ? "No weigh-ins in this range. Try a longer one." : "Add your first weigh-in to start your chart."}</Txt>
        </View>
      </View>
    );
  } else {
    const first = new Date(shown[0].time);
    const last = new Date(shown[shown.length - 1].time);
    const points = shown.length === 1 ? [layout.points[0]] : layout.points;
    const line = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
    const area = points.length > 1 ? `M${points[0].x.toFixed(1)},${baseline} ${points.map((point) => `L${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ")} L${points[points.length - 1].x.toFixed(1)},${baseline} Z` : null;
    const latest = points[points.length - 1];
    const summary = shown.length === 1 ? `Weight in ${unit}, one weigh-in on ${dateFormat.format(first)}.` : `Weight in ${unit}, ${shown.length} weigh-ins from ${dateFormat.format(first)} to ${dateFormat.format(last)}.`;
    const label = { fill: colors.muted, fontSize: 12, fontFamily: fonts.regular };
    body = (
      <View accessibilityLabel={summary} accessibilityRole="image" accessible>
        <Svg height={chartHeight} width={chartWidth}>
          <Defs>
            <LinearGradient id="weightFill" x1="0" x2="0" y1="0" y2="1">
              <Stop offset="0" stopColor={colors.accent} stopOpacity={0.45} />
              <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {grid}
          <SvgText {...label} textAnchor="end" x={chartBox.left - 8} y={chartBox.top + 4}>{String(layout.yMax)}</SvgText>
          <SvgText {...label} textAnchor="end" x={chartBox.left - 8} y={baseline + 4}>{String(layout.yMin)}</SvgText>
          <SvgText {...label} textAnchor="start" x={chartBox.left} y={chartHeight - 8}>{shortDateFormat.format(first)}</SvgText>
          {shown.length > 1 ? <SvgText {...label} textAnchor="end" x={plotRight} y={chartHeight - 8}>{shortDateFormat.format(last)}</SvgText> : null}
          {area ? <Path d={area} fill="url(#weightFill)" /> : null}
          {points.length > 1 ? <Polyline fill="none" points={line} stroke={colors.accentText} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} /> : null}
          {points.map((point, index) => <Circle cx={point.x} cy={point.y} fill={colors.accentText} key={index} r={index === points.length - 1 ? 5.5 : 3} />)}
          {/* The latest value sits to the right of the last point, where the line never goes. A dot alone has it above. */}
          <SvgText fill={colors.ink} fontFamily={fonts.semibold} fontSize={12} textAnchor={points.length > 1 ? "start" : "middle"} x={points.length > 1 ? latest.x + 12 : latest.x} y={points.length > 1 ? latest.y + 4 : latest.y - 12}>
            {`${shown[shown.length - 1].value.toFixed(1)} ${unit}`}
          </SvgText>
        </Svg>
      </View>
    );
  }

  return (
    <Card>
      <Stack gap={12}>
        <Txt variant="section">Weight chart</Txt>
        <Segmented label="Chart range" onChange={setRange} options={chartRanges.map((option) => ({ value: option.key, label: option.label }))} value={range} />
        <View onLayout={(event) => setChartWidth(Math.round(event.nativeEvent.layout.width))} style={{ minHeight: chartHeight }}>
          {chartWidth > 0 || (result && !result.ok) ? body : null}
        </View>
      </Stack>
    </Card>
  );
}

function History({ history, units }: { history: WeighInRow[]; units: PreferredUnits }) {
  const { colors } = useTheme();
  const remove = useAction(deleteWeighIn, "The weigh-in could not be deleted. Please try again.");

  async function removeRow(row: WeighInRow) {
    const when = dateFormat.format(new Date(row.logged_at));
    if (!(await confirmAction({ title: "Delete this weigh-in?", message: `${when} · ${row.weight_kg === null ? "No weight" : formatWeightKg(row.weight_kg, units)}`, confirmLabel: "Delete" }))) return;
    await remove.run(row.id);
  }

  return (
      <Fold note={history.length === 1 ? "Last weigh-in" : `Last ${history.length} weigh-ins`} title={<Txt variant="label">History</Txt>}>
        {history.map((row, index) => {
          const measurements = [
            row.waist_cm !== null && `Waist ${formatLengthCm(row.waist_cm, units)}`,
            row.chest_cm !== null && `Chest ${formatLengthCm(row.chest_cm, units)}`,
            row.hips_cm !== null && `Hips ${formatLengthCm(row.hips_cm, units)}`,
          ].filter(Boolean);
          return (
            <View key={row.id} style={{ borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line, paddingVertical: 4 }}>
              <Row>
                <Txt style={{ flex: 1 }}>{dateFormat.format(new Date(row.logged_at))}</Txt>
                <Txt weight="semibold">{row.weight_kg === null ? "No weight" : formatWeightKg(row.weight_kg, units)}</Txt>
                <IconButton icon="trash" label="Delete" onPress={() => removeRow(row)} style={{ marginRight: -12 }} />
              </Row>
              {measurements.length > 0 ? <Txt tone="muted" variant="small">{measurements.join(" · ")}</Txt> : null}
            </View>
          );
        })}
        {remove.error ? <Alert tone="danger">{remove.error}</Alert> : null}
      </Fold>
  );
}

// Bars in both charts: today or this week is Fit Green, the ones before it a dimmer green, and an empty one a thin grey line.
function ChartBar({ current, height }: { current: boolean; height: number }) {
  const { colors } = useTheme();
  const empty = height === 0;
  return (
    <View style={{ width: "100%", borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: empty ? colors.track : current ? colors.accent : colors.accentText, opacity: empty || current ? 1 : 0.6, height: empty ? 2 : Math.max(4, height) }} />
  );
}

const kcalBars = 112;

// Eaten calories for the last 7 days with a line at the target. Plain numbers, no good or bad colours. Nothing ticked shows
// a dash. The numbers sit under the bars, clear of the line.
export function KcalStrip({ days, targetKcal }: { days: KcalDay[]; targetKcal: number | null | "error" }) {
  const { colors } = useTheme();
  const target = typeof targetKcal === "number" ? targetKcal : null;
  const most = Math.max(1, target ?? 0, ...days.map((day) => day.kcal));
  const anyLogged = days.some((day) => day.logged);
  const dashes = { height: 0, borderTopWidth: 2, borderStyle: "dashed", borderColor: colors.ink } as const;
  return (
    <Card>
      <Stack gap={12}>
        <Stack gap={4}>
          <Txt variant="section">Calories, last 7 days</Txt>
          <Row gap={8}>
            {target !== null && anyLogged ? <View style={[dashes, { width: 20 }]} /> : null}
            <Txt tone="muted" variant="small">{targetKcal === "error" ? "Your target could not be loaded." : target === null ? "Meals ticked as eaten" : <>Target <Txt variant="small" weight="semibold">{formatKcal(target)}</Txt> a day</>}</Txt>
          </Row>
        </Stack>
        {anyLogged ? (
          <View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {days.map((day, index) => {
                const today = index === days.length - 1;
                return (
                  <View accessibilityLabel={`${formatCalendarDate(day.date)}: ${day.logged ? formatKcal(day.kcal) : "nothing ticked as eaten"}`} accessible key={day.date} style={{ flex: 1, alignItems: "center" }}>
                    <View style={{ width: "100%", height: kcalBars, justifyContent: "flex-end", marginBottom: 8 }}>
                      <ChartBar current={today} height={day.logged ? Math.max(4, (day.kcal / most) * kcalBars) : 0} />
                    </View>
                    <Txt numberOfLines={1} variant="xs" weight="semibold">{day.logged ? day.kcal.toLocaleString("en-US") : "—"}</Txt>
                    <Txt numberOfLines={1} tone={today ? "ink" : "muted"} variant="xs" weight={today ? "semibold" : "regular"}>{today ? "Today" : weekdayFormat.format(plainDate(day.date))}</Txt>
                  </View>
                );
              })}
            </View>
            {target !== null ? <View style={[dashes, { position: "absolute", left: 0, right: 0, top: (1 - target / most) * kcalBars, pointerEvents: "none" }]} /> : null}
          </View>
        ) : <Txt tone="muted">Tick a meal as eaten and your days show here.</Txt>}
      </Stack>
    </Card>
  );
}

// Steps or Sleep: the 7-day average (3 days minimum), then the last 7 dates, newest first. Hidden when all 7 days are empty.
export function ActivityListCard({ title, block, format }: { title: string; block: ActivityBlock; format: (value: number) => string }) {
  const { colors } = useTheme();
  if (block.days.every((day) => day.value === null)) return null;
  return (
    <Card>
      <Stack gap={8}>
        <Txt variant="section">{title}</Txt>
        <Txt tone="muted" variant="small">7-day average</Txt>
        {block.average.status === "ok" ? <Txt variant="metric">{format(block.average.value)}</Txt> : <Txt tone="muted">Not enough data yet.</Txt>}
        {block.days.map((day, index) => (
          <Row key={day.date} style={{ justifyContent: "space-between", borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line, paddingVertical: 8 }}>
            <Txt>{formatCalendarDate(day.date)}</Txt>
            <Txt tone={day.value === null ? "muted" : "ink"} weight={day.value === null ? "regular" : "semibold"}>{day.value === null ? "—" : format(day.value)}</Txt>
          </Row>
        ))}
      </Stack>
    </Card>
  );
}

// Hidden until a workout is logged in one of the weeks: "Workouts this week" already says 0.
export function WorkoutBars({ weeks }: { weeks: WeekCount[] }) {
  if (weeks.every((week) => week.count === 0)) return null;
  const ordered = [...weeks].reverse();
  const most = Math.max(1, ...ordered.map((week) => week.count));
  return (
    <Card>
      <Stack gap={16}>
        <Txt variant="section">Workouts per week</Txt>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, height: 160 }}>
          {ordered.map((week, index) => {
            const current = index === ordered.length - 1;
            return (
              <View accessibilityLabel={`Week of ${formatCalendarDate(week.week_start)}: ${week.count} ${week.count === 1 ? "workout" : "workouts"}${current ? " (this week)" : ""}`} accessible key={week.week_start} style={{ flex: 1, alignItems: "center", justifyContent: "flex-end", gap: 4, height: "100%" }}>
                <Txt tone={current ? "ink" : "muted"} weight={current ? "semibold" : "regular"}>{week.count}</Txt>
                <ChartBar current={current} height={(week.count / most) * 100} />
                {/* Every second week, ending with this one: eight dates do not fit side by side at 12 px. */}
                <Txt center style={{ width: 56 }} tone="muted" variant="xs">{(ordered.length - index) % 2 === 1 ? shortDateFormat.format(plainDate(week.week_start)) : " "}</Txt>
              </View>
            );
          })}
        </View>
      </Stack>
    </Card>
  );
}

function StrengthRows({ entries, units }: { entries: StrengthEntry[]; units: PreferredUnits }) {
  const { colors } = useTheme();
  return (
    <View>
      {entries.map((entry, index) => (
        <View key={entry.key} style={{ borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line, paddingVertical: 12, gap: 4 }}>
          <Row align="flex-start" gap={12} style={{ justifyContent: "space-between" }}>
            <Txt style={{ flex: 1 }} weight="semibold">{entry.name}</Txt>
            <Txt tone={entry.first ? "ink" : "muted"} weight={entry.first ? "semibold" : "regular"}>{strengthChangeText(entry, units)}</Txt>
          </Row>
          {([["First", entry.first], ["Latest", entry.latest]] as const).map(([label, best]) => best ? (
            <Row align="flex-start" gap={8} key={label}>
              <Txt style={{ width: 48 }} tone="muted" variant="small">{label}</Txt>
              <Txt style={{ flex: 1 }} tone="muted" variant="small"><Txt variant="small">{strengthSetText(entry, best.set, units)}</Txt> · {formatCalendarDate(best.performedOn)}</Txt>
            </Row>
          ) : null)}
        </View>
      ))}
    </View>
  );
}

// Each logged exercise, first and latest best set. Plain numbers: no scores, no good or bad colours. Hidden until a workout is logged.
export function StrengthCard({ strength, units }: { strength: { entries: StrengthEntry[]; limited: boolean }; units: PreferredUnits }) {
  const { entries, limited } = strength;
  if (entries.length === 0) return null;
  const rest = entries.slice(strengthListShown);
  return (
    <Card>
      <Stack gap={8}>
        <Txt variant="section">Strength</Txt>
        <Txt tone="muted" variant="small">{strengthListNote}{limited ? ` ${strengthLimitNote}` : ""}</Txt>
        <StrengthRows entries={entries.slice(0, strengthListShown)} units={units} />
        {rest.length > 0 ? (
          <Fold title={<Txt variant="label">{rest.length} more {rest.length === 1 ? "exercise" : "exercises"}</Txt>}>
            <StrengthRows entries={rest} units={units} />
          </Fold>
        ) : null}
      </Stack>
    </Card>
  );
}

// This week's workouts against the training days saved in the training plan. The ring stops at full.
export function WorkoutsRingTile({ week, plannedDays }: { week: WeekCount; plannedDays: number | null | "error" }) {
  const failed = plannedDays === "error";
  const planned = failed ? null : plannedDays;
  const { colors } = useTheme();
  const ring = 26;
  const circumference = 2 * Math.PI * ring;
  const share = planned ? Math.min(week.count / planned, 1) : 0;
  return (
    <Card>
      <Row gap={16}>
        {planned ? (
          <View accessibilityLabel={`${week.count} of ${planned} planned workouts this week`} accessibilityRole="image" accessible>
            <Svg height={64} style={{ transform: [{ rotate: "-90deg" }] }} viewBox="0 0 64 64" width={64}>
              <Circle cx={32} cy={32} fill="none" r={ring} stroke={colors.track} strokeWidth={7} />
              <Circle cx={32} cy={32} fill="none" r={ring} stroke={colors.accentText} strokeDasharray={`${circumference}`} strokeDashoffset={circumference * (1 - share)} strokeLinecap="round" strokeWidth={share === 0 ? 0 : 7} />
            </Svg>
          </View>
        ) : null}
        <Stack gap={4} style={{ flex: 1 }}>
          <Txt tone="muted" variant="small">Workouts this week</Txt>
          <Txt variant="metric">{week.count}{planned ? <Txt tone="muted" variant="h2"> / {planned}</Txt> : null}</Txt>
          {failed ? <Txt tone="muted" variant="small">Your training days could not be loaded.</Txt> : planned ? <Txt tone="muted" variant="small">Week of {formatCalendarDate(week.week_start)}</Txt> : <Button onPress={() => router.push("/training-plan")} size="sm" variant="secondary">Set training days</Button>}
        </Stack>
      </Row>
    </Card>
  );
}
