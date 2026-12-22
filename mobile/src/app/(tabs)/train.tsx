import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { formatCalendarDate } from "@/lib/calendar-date";
import { choiceLabel, planSummary, restText, schemeText } from "@/lib/workouts/format";
import { nextWorkout, restUntil } from "@/lib/workouts/next-up";
import { scheduleSummary, weekdayByDayKey } from "@/lib/workouts/schedule";
import type { EarlierLog } from "@/lib/workouts/progression";
import { bestSetText } from "@/lib/workouts/strength";
import { orderSwaps } from "@/lib/workouts/swaps";
import { applySwaps, resolveTemplate, resolveTemplateByKey, swapOptions } from "@/lib/workouts/templates";
import { weekStart } from "@/lib/week";
import type { PreferredUnits } from "@/lib/weigh-in";
import { Icon } from "~/components/icon";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { Alert, Badge, Button, Card, IconButton, Row, Stack, TextLink, Txt } from "~/components/ui";
import { useAction } from "~/lib/actions";
import { clockNow } from "~/lib/clock";
import { keys } from "~/lib/query";
import { supabase } from "~/lib/supabase";
import { useNoticeParam } from "~/lib/use-notice-param";
import { useScreenData } from "~/lib/use-screen-data";
import { resetSwap, saveSwap } from "~/services/workouts";
import { useTheme } from "~/theme/theme";

const recentWorkoutLimit = 10;
// A new workout opens its finish screen instead.
const savedNotices: Record<string, string> = { updated: "Workout updated.", deleted: "Workout deleted." };

function dayName(templateKey: string, dayKey: string): string {
  return resolveTemplateByKey(templateKey)?.days.find((day) => day.key === dayKey)?.name ?? dayKey;
}

// The same reads as the web Workouts page.
async function loadTrain(today: string) {
  const [{ data: saved, error }, { data: recent, error: recentError }, { data: weekLogs }, { data: profile }] = await Promise.all([
    supabase.from("user_preferences").select("experience, equipment, training_days").maybeSingle(),
    supabase.from("workout_logs").select("id, template_key, day_key, performed_on, workout_log_sets(exercise_key, set_number, reps, seconds, weight_kg)").order("performed_on", { ascending: false }).order("created_at", { ascending: false }).limit(recentWorkoutLimit),
    // This week's logs, for "Next up". If they cannot be read, the badge is simply left out.
    supabase.from("workout_logs").select("template_key, day_key").gte("performed_on", weekStart(today)).lte("performed_on", today),
    supabase.from("profiles").select("preferred_units").maybeSingle(),
  ]);
  const units: PreferredUnits = profile?.preferred_units === "imperial" ? "imperial" : "metric";
  // Never guess level, equipment, or days. A saved row that no longer fits any template is treated as not set.
  const defaultTemplate = saved ? resolveTemplate(saved.experience, saved.training_days, saved.equipment) : null;
  const { data: savedSwaps, error: swapsError } = defaultTemplate
    ? await supabase.from("user_exercise_swaps").select("slot_key, exercise_key, updated_at").eq("template_key", defaultTemplate.key)
    : { data: null, error: null };
  const template = defaultTemplate ? applySwaps(defaultTemplate, orderSwaps(savedSwaps ?? [])) : null;
  const nextUp = defaultTemplate && saved && weekLogs
    ? nextWorkout(defaultTemplate.days, saved.training_days, weekLogs.filter((log) => log.template_key === defaultTemplate.key).map((log) => log.day_key))
    : null;
  const defaultExerciseBySlot = new Map(defaultTemplate?.days.flatMap((day) => day.slots.map((slot) => [slot.key, slot.exercise.key] as const)));
  return { ok: true as const, planError: Boolean(error || swapsError), template, nextUp, defaultExerciseBySlot, recent: recentError ? null : recent ?? [], units };
}

// Train (web: /workouts): the plan with swaps, and recent workouts.
export default function Train() {
  const saved = useNoticeParam("saved");
  const { today } = clockNow();
  const screen = useScreenData([...keys.workouts, today], () => loadTrain(today));
  if (screen.loading) return <LoadingView label="Loading your plan…" />;
  if (!screen.data) return <ErrorView message={screen.error ?? "Your workout plan could not be loaded."} offline={screen.offline} onRetry={screen.retry} />;
  const { planError, template, nextUp, defaultExerciseBySlot, recent, units } = screen.data;
  // The one workout shown open. If this week's logs could not be read, that is the plan's first day.
  const openDayKey = nextUp?.status === "next" ? nextUp.dayKey : nextUp ? null : template?.days[0]?.key;
  const weekdays = weekdayByDayKey(template?.days ?? []);
  // The next workout first, then the other days in the plan's order.
  const days = [...(template?.days ?? [])].sort((a, b) => Number(b.key === openDayKey) - Number(a.key === openDayKey));

  return (
    <Screen onRefresh={screen.refresh} refreshing={screen.refreshing} topInset>
      <Row style={{ justifyContent: "space-between" }}>
        <Txt variant="title">Train</Txt>
        {template ? <Button onPress={() => router.push("/training-plan")} variant="secondary">Change plan</Button> : null}
      </Row>
      {saved && savedNotices[saved] ? (
        <Alert tone="success">
          <Txt>{savedNotices[saved]}{saved === "deleted" ? null : <> <TextLink onPress={() => router.navigate("/progress")}>See your progress</TextLink></>}</Txt>
        </Alert>
      ) : null}

      {planError ? (
        <Alert tone="danger">Your workout plan could not be loaded. Please try again.</Alert>
      ) : !template ? (
        <Card>
          <Stack gap={12}>
            <Txt tone="muted">Save your experience, equipment, and training days to see your workout plan.</Txt>
            <Button onPress={() => router.push("/training-plan")}>Set up training plan</Button>
          </Stack>
        </Card>
      ) : (
        <>
          <Txt tone="muted" variant="small">
            {planSummary(template.level, template.days.length, template.equipment)}{nextUp ? ` · ${nextUp.done} of ${nextUp.planned} done this week` : ""}
          </Txt>
          {scheduleSummary(template.days) ? <Txt tone="muted" variant="small">{scheduleSummary(template.days)}</Txt> : null}
          {nextUp?.status === "done" ? <Txt weight="semibold">All {nextUp.planned} workouts are done this week.</Txt> : null}
          {days.map((day) => (
            <DayPlan
              day={day}
              weekday={weekdays.get(day.key)}
              defaultExerciseBySlot={defaultExerciseBySlot}
              isNext={nextUp?.status === "next" && nextUp.dayKey === day.key}
              isOpen={day.key === openDayKey}
              key={`${day.key}:${day.key === openDayKey}`}
              restDay={restUntil(nextUp, today)}
              template={template}
            />
          ))}
        </>
      )}

      <Card>
        <Txt variant="section">Recent workouts</Txt>
        {recent === null ? (
          <Alert tone="danger">Your recent workouts could not be loaded. Please try again.</Alert>
        ) : recent.length === 0 ? (
          <Txt tone="muted">No workouts logged yet.</Txt>
        ) : (
          recent.map((log, index) => <RecentWorkout first={index === 0} key={log.id} log={log} units={units} />)
        )}
      </Card>
    </Screen>
  );
}

type PlanTemplate = NonNullable<Awaited<ReturnType<typeof loadTrain>>["template"]>;

// isOpen: the one workout to do next, shown open with the main button. The other days fold to one line.
// restDay: today is a rest day, and this is the weekday of the next workout.
function DayPlan({ day, weekday, template, isNext, isOpen, restDay, defaultExerciseBySlot }: { day: PlanTemplate["days"][number]; weekday?: string; template: PlanTemplate; isNext: boolean; isOpen: boolean; restDay: string | null; defaultExerciseBySlot: Map<string, string> }) {
  const { colors } = useTheme();
  const [unfolded, setUnfolded] = useState(false);
  const log = () => router.push(`/workout/new?day=${day.key}`);
  const title = <Txt variant="section">{weekday ? <Txt tone="muted" variant="small">{weekday} </Txt> : null}{day.name}</Txt>;
  return (
    <Card compact={!isOpen}>
      <Stack gap={16}>
        {isOpen ? (
          <>
            {restDay ? <Txt tone="muted">Today is a rest day. This one is for {restDay}.</Txt> : null}
            <Row gap={8}>
              {title}
              {isNext ? (
                <Badge>Next up</Badge>
              ) : null}
            </Row>
            <Button full onPress={log} variant={restDay ? "secondary" : "primary"}>{restDay ? "Train today instead" : "Log this workout"}</Button>
          </>
        ) : (
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: unfolded }} onPress={() => setUnfolded((value) => !value)} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}>
            <View style={{ flex: 1 }}>{title}</View>
            <Txt tone="muted" variant="small">{day.slots.length} exercises</Txt>
            <View style={{ transform: [{ rotate: unfolded ? "90deg" : "0deg" }] }}><Icon color={colors.muted} name="chevron-right" /></View>
          </Pressable>
        )}
        {!isOpen && unfolded ? <Button onPress={log} size="sm" variant="secondary">Log this workout</Button> : null}
        {(isOpen || unfolded) && day.slots.map((slot) => {
          const defaultKey = defaultExerciseBySlot.get(slot.key);
          return (
            <SwapControl
              choices={swapOptions(template, slot.key).filter((option) => option.key !== defaultKey).map((option) => ({ key: option.key, label: choiceLabel(option) }))}
              exerciseName={slot.exercise.name}
              isSwapped={slot.exercise.key !== defaultKey}
              key={slot.key}
              slotKey={slot.key}
              templateKey={template.key}
            >
              <Txt weight="semibold">{slot.exercise.name}</Txt>
              <Txt tone="muted">{schemeText(slot.scheme, slot.exercise)} · {restText(slot.scheme)}</Txt>
              {slot.exercise.cue ? <Txt accessibilityLabel={`Form tip: ${slot.exercise.cue}`} accessibilityRole="text" style={{ fontStyle: "italic" }} tone="muted" variant="small">{slot.exercise.cue}</Txt> : null}
            </SwapControl>
          );
        })}
      </Stack>
    </Card>
  );
}

// An exercise of the plan (children: its name and sets) with Swap beside it. The other choices open under both.
function SwapControl({ templateKey, slotKey, exerciseName, choices, isSwapped, children }: { templateKey: string; slotKey: string; exerciseName: string; children: ReactNode; choices: { key: string; label: string }[]; isSwapped: boolean }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const swap = useAction(saveSwap, "Your swap could not be saved. Please try again.");
  const reset = useAction(resetSwap, "Your swap could not be reset. Please try again.");
  const busy = swap.pending || reset.pending;

  return (
    <Stack gap={8}>
      <Row align="flex-start" style={{ justifyContent: "space-between" }}>
        <Stack gap={4} style={{ flex: 1 }}>{children}</Stack>
        {choices.length > 0 || isSwapped ? (
          <Pressable accessibilityLabel={`Swap ${exerciseName}`} accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingLeft: 8, marginTop: -8 }}>
            <Icon color={colors.muted} name="swap" size={16} />
            <Txt tone="muted" variant="label">Swap</Txt>
          </Pressable>
        ) : null}
      </Row>
      {open && isSwapped ? (
        <Button disabled={busy} onPress={async () => { if ((await reset.run({ templateKey, slotKey })).ok) setOpen(false); }} size="sm" style={{ marginLeft: -12 }} variant="ghost">Reset to default</Button>
      ) : null}
      {open && choices.length > 0 ? (
        <View style={{ borderRadius: 12, borderWidth: 1, borderColor: colors.line, overflow: "hidden" }}>
          {choices.map((choice, index) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              key={choice.key}
              onPress={async () => {
                if ((await swap.run({ templateKey, slotKey, exerciseKey: choice.key })).ok) setOpen(false);
              }}
              style={({ pressed }) => ({ paddingHorizontal: 12, paddingVertical: 12, minHeight: 44, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line, backgroundColor: pressed ? colors.selected : "transparent", opacity: busy ? 0.6 : 1 })}
            >
              <Txt>{choice.label}</Txt>
            </Pressable>
          ))}
        </View>
      ) : null}
      {swap.error || reset.error ? <Txt tone="danger">{swap.error ?? reset.error}</Txt> : null}
    </Stack>
  );
}

type RecentLog = NonNullable<Awaited<ReturnType<typeof loadTrain>>["recent"]>[number];

function RecentWorkout({ log, units, first }: { log: RecentLog; units: PreferredUnits; first: boolean }) {
  const { colors } = useTheme();
  const sets = log.workout_log_sets as EarlierLog["workout_log_sets"];
  const best = bestSetText(sets, units);
  const name = dayName(log.template_key, log.day_key);
  const date = formatCalendarDate(log.performed_on);
  return (
    <Row style={{ justifyContent: "space-between", paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: colors.line }}>
      <Stack gap={4} style={{ flex: 1 }}>
        <Txt weight="semibold">{name}</Txt>
        {best ? <Txt variant="small">Best set: {best}</Txt> : null}
        <Txt tone="muted" variant="small">{date} · {sets.length} {sets.length === 1 ? "set" : "sets"}</Txt>
      </Stack>
      <IconButton icon="edit" label={`Edit ${name}, ${date}`} onPress={() => router.push(`/workout/${log.id}`)} style={{ marginRight: -12 }} />
    </Row>
  );
}
