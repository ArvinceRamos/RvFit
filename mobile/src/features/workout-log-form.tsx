import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, type TextInput } from "react-native";
import { isCalendarDate } from "@/lib/meal";
import type { PreferredUnits } from "@/lib/weigh-in";
import { clearWorkoutDraft, readWorkoutDraft, workoutDraftKey, writeWorkoutDraft, type WorkoutDraft } from "@/lib/workout-draft";
import { convertWeightText, maxSetsPerExercise, weightUnit, type LogSlot, type SetFields } from "@/lib/workouts/log";
import { blankSet, editSet, fillFromLast, fillNote, hintNote, swapNote, tickSet } from "@/lib/workouts/log-sets";
import { isBarbellExercise, plateText } from "@/lib/workouts/plates";
import { lastSessionSets, lastTimeText, progressionPrompt } from "@/lib/workouts/progression";
import { stuckTip } from "@/lib/workouts/strength";
import { DateStepper } from "~/components/date-stepper";
import { Screen } from "~/components/screen";
import { Alert, Button, Card, Chip, Field, IconButton, Row, Segmented, Stack, TickBox, Tile, Txt } from "~/components/ui";
import { clockNow } from "~/lib/clock";
import { confirmAction, useAction } from "~/lib/actions";
import { refreshAll } from "~/lib/query";
import { deleteWorkoutLog, fetchLastSessions, saveWorkoutLog } from "~/services/workouts";

// The workout log form (web: src/components/workout-log-form.tsx). Unsaved sets are kept on the phone
// as a draft, so leaving the screen or closing the app does not lose them.

export type WorkoutLogInitial = {
  logId: string | null;
  templateKey: string;
  dayKey: string;
  date: string;
  duration: string;
  entries: Record<string, { exerciseKey: string; sets: SetFields[] }>;
};

type EntryState = { exerciseKey: string; sets: SetFields[] };
const offlineError = "Your workout could not be sent. Check your connection and press Save again.";

function storage(): Storage {
  return globalThis.localStorage as Storage;
}

function readDraft(key: string, slots: LogSlot[]): WorkoutDraft | null {
  try {
    return readWorkoutDraft(storage(), key, slots);
  } catch {
    return null;
  }
}

export function WorkoutLogForm({ initial, slots, units: savedUnits, showHistory }: { initial: WorkoutLogInitial; slots: LogSlot[]; units: PreferredUnits; showHistory: boolean }) {
  const today = clockNow().today;
  const draftKey = workoutDraftKey(initial.logId, initial.templateKey, initial.dayKey);
  // What the form shows with no draft: the saved log when editing, otherwise the plan.
  const [baseline] = useState<WorkoutDraft>(() => ({
    date: initial.date || today,
    units: savedUnits,
    duration: initial.duration,
    entries: Object.fromEntries(
      slots.map((slot) => [slot.slotKey, initial.entries[slot.slotKey] ?? { exerciseKey: slot.plannedExerciseKey, sets: Array.from({ length: slot.plannedSets }, () => ({ ...blankSet })) }]),
    ),
  }));
  const [restored, setRestored] = useState(() => readDraft(draftKey, slots));
  const [date, setDate] = useState((restored ?? baseline).date);
  const [entries, setEntries] = useState<Record<string, EntryState>>((restored ?? baseline).entries);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [units, setUnits] = useState<PreferredUnits>((restored ?? baseline).units);
  const [duration, setDuration] = useState((restored ?? baseline).duration ?? baseline.duration ?? "");
  // The exercise whose other choices are open. One line per exercise otherwise, like the web's select.
  const [choosing, setChoosing] = useState<string | null>(null);
  // The reps box of each set, and the empty one that a tick asked for.
  const amountInputs = useRef<Record<string, TextInput | null>>({});
  const [needsAmount, setNeedsAmount] = useState<string | null>(null);
  // One save key per new workout, kept in the draft once Save is pressed, so pressing Save again
  // after a lost reply updates that workout instead of adding a second one.
  const [saveKey] = useState(() => restored?.saveKey ?? (initial.logId ? undefined : globalThis.crypto?.randomUUID?.()));
  const [keySent, setKeySent] = useState(() => restored?.saveKey !== undefined);

  // Keep the draft in step with the form. A form that matches its starting point keeps no draft.
  useEffect(() => {
    const current: WorkoutDraft = { date, units, duration, entries };
    try {
      if (!keySent && JSON.stringify(current) === JSON.stringify(baseline)) clearWorkoutDraft(storage(), draftKey);
      else writeWorkoutDraft(storage(), draftKey, keySent && saveKey ? { ...current, saveKey } : current);
    } catch {
      // Storage can fail; the form still works without a draft.
    }
  }, [date, units, entries, duration, baseline, draftKey, keySent, saveKey]);

  function discardDraft() {
    setDate(baseline.date);
    setUnits(baseline.units);
    setEntries(baseline.entries);
    setDuration(baseline.duration ?? "");
    setRestored(null);
    setKeySent(false);
  }

  // Earlier sessions before the chosen date, loaded again when the date changes.
  const exerciseKeys = [...new Set(slots.flatMap((slot) => slot.choices.map((choice) => choice.key)))];
  const history = useQuery({
    queryKey: ["workouts", "last-sessions", date, exerciseKeys.join(",")],
    queryFn: () => fetchLastSessions(date, exerciseKeys),
    enabled: showHistory && isCalendarDate(date),
  });
  const earlier = history.data?.ok ? history.data : undefined;
  const sessions = earlier?.sessions;
  const hasHints = slots.some((slot) => sessions?.[entries[slot.slotKey].exerciseKey]);

  function updateEntry(slotKey: string, change: (entry: EntryState) => EntryState) {
    setEntries((current) => ({ ...current, [slotKey]: change(current[slotKey]) }));
  }
  function chooseExercise(slot: LogSlot, exerciseKey: string) {
    const loaded = slot.choices.find((choice) => choice.key === exerciseKey)?.loaded ?? false;
    // An unloaded exercise has no weight, so clear any weights typed for the previous choice.
    updateEntry(slot.slotKey, (entry) => ({ exerciseKey, sets: loaded ? entry.sets : entry.sets.map((set) => ({ ...set, weight: "" })) }));
  }
  // Typed weights are converted so they keep meaning the same weight in the new unit.
  function switchUnits(next: PreferredUnits) {
    if (next === units) return;
    setEntries((current) =>
      Object.fromEntries(Object.entries(current).map(([slotKey, entry]) => [slotKey, { ...entry, sets: entry.sets.map((set) => ({ ...set, weight: convertWeightText(set.weight, units, next) })) }])),
    );
    setUnits(next);
  }
  function updateSet(slotKey: string, index: number, changes: Parameters<typeof editSet>[1]) {
    setNeedsAmount(null);
    updateEntry(slotKey, (entry) => ({ ...entry, sets: entry.sets.map((set, setIndex) => (setIndex === index ? editSet(set, changes) : set)) }));
  }

  // The last set stays: leaving it empty already skips the exercise.
  function removeSet(slotKey: string, index: number) {
    setNeedsAmount(null);
    updateEntry(slotKey, (entry) => ({ ...entry, sets: entry.sets.filter((_, setIndex) => setIndex !== index) }));
  }

  // On a saved workout only. Runs before the lists reload, so this screen does not ask for a workout that is gone.
  const remove = useAction(deleteWorkoutLog, "The workout could not be deleted. Please try again.", () => {
    try {
      clearWorkoutDraft(storage(), draftKey);
    } catch {}
    router.dismissTo({ pathname: "/train", params: { saved: "deleted" } });
  });
  async function removeWorkout() {
    if (await confirmAction({ title: "Delete this workout?", confirmLabel: "Yes, delete" })) await remove.run(initial.logId);
  }

  async function submit() {
    setSaving(true);
    setError(undefined);
    if (saveKey) {
      setKeySent(true);
      try {
        writeWorkoutDraft(storage(), draftKey, { date, units, duration, entries, saveKey });
      } catch {}
    }
    let result: Awaited<ReturnType<typeof saveWorkoutLog>>;
    try {
      result = await saveWorkoutLog({
        logId: initial.logId,
        saveKey,
        templateKey: initial.templateKey,
        dayKey: initial.dayKey,
        date,
        units,
        duration,
        entries: slots.map((slot) => ({ slotKey: slot.slotKey, ...entries[slot.slotKey] })),
      });
    } catch {
      // No connection, or the reply was lost on the way back.
      setSaving(false);
      setError(saveKey || initial.logId ? `${offlineError} It will not be saved twice.` : offlineError);
      return;
    }
    if (!result.ok) {
      setSaving(false);
      setError(result.error);
      return;
    }
    try {
      clearWorkoutDraft(storage(), draftKey);
    } catch {}
    // Go on straight away; every screen reloads its data in the background.
    void refreshAll();
    if (initial.logId) router.dismissTo({ pathname: "/train", params: { saved: "updated" } });
    // The finish screen takes the form's place, so Back does not open an empty form.
    else router.replace({ pathname: "/workout/done", params: { id: result.logId } });
  }

  return (
    <Screen
      footer={
        <Stack gap={8}>
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <Button full loading={saving} loadingText="Saving…" onPress={submit}>Save workout</Button>
        </Stack>
      }
    >
      {initial.logId ? (
        <Stack gap={4}>
          <Button accessibilityLabel="Delete workout" icon="trash" loading={remove.pending} loadingText="Deleting…" onPress={removeWorkout} size="sm" style={{ alignSelf: "flex-end", marginRight: -12 }} variant="ghost">Delete</Button>
          {remove.error ? <Txt accessibilityRole="alert" tone="danger">{remove.error}</Txt> : null}
        </Stack>
      ) : null}
      {restored ? (
        <Alert tone="warn">
          <Row style={{ justifyContent: "space-between" }} wrap>
            <Txt tone="warn">Restored your unsaved workout.</Txt>
            <Button onPress={discardDraft} size="sm" variant="secondary">Discard draft</Button>
          </Row>
        </Alert>
      ) : null}
      <DateStepper label="Date" onChange={setDate} today={today} value={date} />
      <Row align="flex-start">
        <Stack gap={8} style={{ flex: 1 }}>
          <Txt variant="label">Weight units</Txt>
          <Segmented label="Weight units" onChange={switchUnits} options={[{ value: "metric", label: weightUnit("metric") }, { value: "imperial", label: weightUnit("imperial") }]} value={units} />
        </Stack>
        <Field keyboardType="number-pad" label="Duration (minutes)" onChangeText={setDuration} style={{ flex: 1 }} value={duration} />
      </Row>
      <Txt tone="muted">{fillNote}{hasHints ? ` ${hintNote}` : ""}</Txt>
      {/* Placeholder effort guidance pending qualified review (docs/PHASE3.md). */}
      <Tile>
        <Txt><Txt weight="semibold">How hard?</Txt> <Txt tone="muted">End each set when you could do about 1–3 more good reps. Stop if form breaks down or anything hurts.</Txt></Txt>
      </Tile>

      {slots.map((slot) => {
        const entry = entries[slot.slotKey];
        const choice = slot.choices.find((item) => item.key === entry.exerciseKey) ?? slot.choices[0];
        const amountLabel = choice.measure === "seconds" ? "Seconds" : "Reps";
        const last = sessions?.[entry.exerciseKey];
        // Last time's numbers in the chosen unit. Shown as placeholders only, so they are never sent.
        const hints = last ? lastSessionSets(last, choice, units) : [];
        // One suggestion at most: reaching the top of the range comes before the stuck tip.
        const prompt = last ? progressionPrompt(last, choice, slot.plannedSets, units) ?? (earlier?.stuck.includes(entry.exerciseKey) ? stuckTip(choice) : null) : null;
        return (
          <Card key={slot.slotKey} style={{ gap: 12 }}>
            <Stack gap={8}>
              <Row style={{ justifyContent: "space-between" }}>
                <Txt style={{ flex: 1 }} variant="section">{choice.name}</Txt>
                {slot.choices.length > 1 ? (
                  <Button
                    accessibilityLabel={choosing === slot.slotKey ? `Close the choices for ${choice.name}` : `Swap ${choice.name}`}
                    onPress={() => setChoosing((open) => (open === slot.slotKey ? null : slot.slotKey))}
                    icon={choosing === slot.slotKey ? "close" : "swap"}
                    size="sm"
                    style={{ marginRight: -12 }}
                    variant="ghost"
                  >
                    {choosing === slot.slotKey ? "Close" : "Swap"}
                  </Button>
                ) : null}
              </Row>
              {choosing === slot.slotKey ? (
                <Row gap={8} wrap>
                  <Txt style={{ width: "100%" }} tone="muted" variant="small">{swapNote}</Txt>
                  {slot.choices.map((item) => (
                    <Chip
                      key={item.key}
                      label={item.label}
                      onPress={() => {
                        chooseExercise(slot, item.key);
                        setChoosing(null);
                      }}
                      selected={entry.exerciseKey === item.key}
                    />
                  ))}
                </Row>
              ) : null}
            </Stack>
            <Txt tone="muted">Plan: {slot.planText}</Txt>
            {choice.cue ? <Txt accessibilityLabel={`Form tip: ${choice.cue}`} style={{ fontStyle: "italic" }} tone="muted" variant="small">{choice.cue}</Txt> : null}
            {sessions ? (
              <Stack gap={8}>
                <Txt tone="muted" variant="small">Last time: {last ? lastTimeText(last, choice.measure, units) : "not logged yet"}</Txt>
                {prompt ? <Txt weight="semibold">{prompt}</Txt> : null}
              </Stack>
            ) : null}
            {entry.sets.map((set, index) => {
              const plates = choice.loaded && isBarbellExercise(choice.key) ? plateText(set.weight, units) : null;
              const amountId = `${slot.slotKey}-${index}`;
              return (
                <Stack gap={4} key={index}>
                  <Row align="flex-end" gap={8}>
                    <Pressable
                      accessibilityLabel={`Set ${index + 1} done`}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: set.done ?? false }}
                      onPress={() => {
                        const ticked = tickSet(set, !set.done);
                        setNeedsAmount(ticked ? null : amountId);
                        if (ticked) updateEntry(slot.slotKey, (current) => ({ ...current, sets: current.sets.map((item, setIndex) => (setIndex === index ? ticked : item)) }));
                        else amountInputs.current[amountId]?.focus();
                      }}
                      style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 44, height: 46 }}
                    >
                      <TickBox checked={set.done ?? false} />
                      <Txt variant="label">{index + 1}</Txt>
                    </Pressable>
                    <Field inputRef={(input) => { amountInputs.current[amountId] = input; }} placeholder={hints[index]?.amount} accessibilityLabel={`Set ${index + 1} ${amountLabel.toLowerCase()}`} keyboardType="number-pad" label={amountLabel} labelHidden={index > 0} onChangeText={(amount) => updateSet(slot.slotKey, index, { amount })} style={{ flex: 1 }} value={set.amount} />
                    {choice.loaded ? <Field placeholder={hints[index]?.weight} accessibilityLabel={`Set ${index + 1} weight${choice.perDumbbell ? " per dumbbell" : ""} (${weightUnit(units)})`} keyboardType="decimal-pad" label={choice.perDumbbell ? `${weightUnit(units)} per dumbbell` : `Weight (${weightUnit(units)})`} labelHidden={index > 0} onChangeText={(weight) => updateSet(slot.slotKey, index, { weight })} style={{ flex: 1 }} value={set.weight} /> : null}
                    {entry.sets.length > 1 ? (
                      <IconButton icon="close" label={`Remove set ${index + 1}`} onPress={() => removeSet(slot.slotKey, index)} />
                    ) : null}
                  </Row>
                  {needsAmount === amountId ? <Txt accessibilityRole="alert" tone="warn">Type your {amountLabel.toLowerCase()} first, then tick the set.</Txt> : null}
                  {plates ? <Txt tone="muted" variant="small">{plates}</Txt> : null}
                </Stack>
              );
            })}
            <Row gap={8} style={last ? undefined : { marginLeft: -12 }} wrap>
              {last ? (
                <Button
                  accessibilityLabel={`Use last time for ${choice.name}`}
                  onPress={() => {
                    setNeedsAmount(null);
                    updateEntry(slot.slotKey, (current) => ({ ...current, sets: fillFromLast(current.sets, hints) }));
                  }}
                  size="sm"
                  variant="secondary"
                >
                  Use last time
                </Button>
              ) : null}
              {entry.sets.length < maxSetsPerExercise ? (
                <Button icon="plus" onPress={() => updateEntry(slot.slotKey, (current) => ({ ...current, sets: [...current.sets, { ...blankSet }] }))} size="sm" variant="ghost">Add set</Button>
              ) : null}
            </Row>
          </Card>
        );
      })}
    </Screen>
  );
}
