"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icon";
import { loadLastSessionsAction, saveWorkoutLogAction, type LastSessionsResult } from "@/app/workouts/actions";
import { isCalendarDate } from "@/lib/meal";
import { localToday } from "@/lib/calendar-date";
import type { PreferredUnits } from "@/lib/weigh-in";
import { clearWorkoutDraft, readWorkoutDraft, workoutDraftKey, writeWorkoutDraft, type WorkoutDraft } from "@/lib/workout-draft";
import { convertWeightText, maxSetsPerExercise, weightUnit, type LogSlot, type SetFields } from "@/lib/workouts/log";
import { blankSet, editSet, fillFromLast, fillNote, hintNote, swapNote, tickSet } from "@/lib/workouts/log-sets";
import { isBarbellExercise, plateText } from "@/lib/workouts/plates";
import { lastSessionSets, lastTimeText, progressionPrompt } from "@/lib/workouts/progression";
import { stuckTip } from "@/lib/workouts/strength";

export type WorkoutLogInitial = {
  logId: string | null;
  templateKey: string;
  dayKey: string;
  date: string;
  /** The saved Duration (minutes) as text; blank when none. */
  duration: string;
  /** Saved entries by slot key, when editing. Slots without one start from the plan. */
  entries: Record<string, { exerciseKey: string; sets: SetFields[] }>;
};

type EntryState = { exerciseKey: string; sets: SetFields[] };

// The scroll margin keeps a focused field clear of the Save bar.
const fieldClass = "field w-full min-w-0 scroll-mb-32";
// Tick and set number, reps, weight, remove.
const setRow = "grid grid-cols-[2.75rem_minmax(0,8rem)_minmax(0,8rem)_2.75rem] gap-x-2 sm:gap-x-3";

type WorkoutLogFormProps = {
  initial: WorkoutLogInitial;
  slots: LogSlot[];
  /** The user's saved units. The kg/lb switch starts here. */
  units: PreferredUnits;
  /** New workouts show the last session and an optional progression prompt. Edits do not. */
  showHistory: boolean;
};

const subscribeNever = () => () => {};

const offlineError = "Your workout could not be sent. Check your connection and press Save again.";

// randomUUID needs a secure page (https or localhost). Without it there is no key, and a retry
// behaves as before.
function newSaveKey(): string | undefined {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : undefined;
}

// The server cannot see the browser's saved draft, so the form renders from the plan first
// and starts again from the draft (if any) once it is running in the browser.
export function WorkoutLogForm(props: WorkoutLogFormProps) {
  const inBrowser = useSyncExternalStore(subscribeNever, () => true, () => false);
  return <LogForm key={inBrowser ? "browser" : "server"} {...props} inBrowser={inBrowser} />;
}

function readDraft(key: string, slots: LogSlot[]): WorkoutDraft | null {
  try {
    return readWorkoutDraft(window.localStorage, key, slots);
  } catch {
    return null;
  }
}

function LogForm({ initial, slots, units: savedUnits, showHistory, inBrowser }: WorkoutLogFormProps & { inBrowser: boolean }) {
  const router = useRouter();
  const draftKey = workoutDraftKey(initial.logId, initial.templateKey, initial.dayKey);
  // What the form shows with no draft: the saved log when editing, otherwise the plan.
  const [baseline] = useState<WorkoutDraft>(() => ({
    date: initial.date || localToday(),
    units: savedUnits,
    duration: initial.duration,
    entries: Object.fromEntries(
      slots.map((slot) => [
        slot.slotKey,
        initial.entries[slot.slotKey] ?? {
          exerciseKey: slot.plannedExerciseKey,
          sets: Array.from({ length: slot.plannedSets }, () => ({ ...blankSet })),
        },
      ]),
    ),
  }));
  const [restored, setRestored] = useState(() => (inBrowser ? readDraft(draftKey, slots) : null));
  const [date, setDate] = useState((restored ?? baseline).date);
  const [entries, setEntries] = useState<Record<string, EntryState>>((restored ?? baseline).entries);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [units, setUnits] = useState<PreferredUnits>((restored ?? baseline).units);
  // A draft from before this field existed keeps the saved duration.
  const [duration, setDuration] = useState((restored ?? baseline).duration ?? baseline.duration ?? "");
  // A new workout has one save key. Once Save is pressed it is kept in the draft, so pressing Save
  // again (after a lost reply or a reload) updates that workout instead of adding a second one.
  const [saveKey] = useState(() => restored?.saveKey ?? (initial.logId ? undefined : newSaveKey()));
  const [keySent, setKeySent] = useState(() => restored?.saveKey !== undefined);

  // Keep the draft in step with the form. A form that matches its starting point keeps no draft.
  useEffect(() => {
    if (!inBrowser) return;
    const current: WorkoutDraft = { date, units, duration, entries };
    try {
      if (!keySent && JSON.stringify(current) === JSON.stringify(baseline)) clearWorkoutDraft(window.localStorage, draftKey);
      else writeWorkoutDraft(window.localStorage, draftKey, keySent && saveKey ? { ...current, saveKey } : current);
    } catch {
      // Storage can be blocked or full; the form still works without a draft.
    }
  }, [inBrowser, date, units, entries, duration, baseline, draftKey, keySent, saveKey]);

  function discardDraft() {
    setDate(baseline.date);
    setUnits(baseline.units);
    setEntries(baseline.entries);
    setDuration(baseline.duration ?? "");
    setRestored(null);
    setKeySent(false);
  }

  // Earlier sessions before the chosen date, fetched again whenever the date changes.
  const [history, setHistory] = useState<{ date: string; result: LastSessionsResult }>();
  const exerciseKeys = [...new Set(slots.flatMap((slot) => slot.choices.map((choice) => choice.key)))];
  const exerciseKeysText = exerciseKeys.join(",");
  const canLoadHistory = showHistory && isCalendarDate(date);
  useEffect(() => {
    if (!canLoadHistory) return;
    let cancelled = false;
    loadLastSessionsAction(date, exerciseKeysText.split(","))
      .then((result) => { if (!cancelled) setHistory({ date, result }); })
      .catch(() => { if (!cancelled) setHistory({ date, result: { ok: false } }); });
    return () => { cancelled = true; };
  }, [canLoadHistory, date, exerciseKeysText]);
  const earlier = history?.date === date && history.result.ok ? history.result : undefined;
  const sessions = earlier?.sessions;
  const hasHints = slots.some((slot) => sessions?.[entries[slot.slotKey].exerciseKey]);
  // The exercise whose other choices are open, and the empty box that a tick asked for.
  const [swapSlot, setSwapSlot] = useState<string | null>(null);
  const [needsAmount, setNeedsAmount] = useState<string | null>(null);

  function updateEntry(slotKey: string, change: (entry: EntryState) => EntryState) {
    setEntries((current) => ({ ...current, [slotKey]: change(current[slotKey]) }));
  }

  function chooseExercise(slot: LogSlot, exerciseKey: string) {
    const loaded = slot.choices.find((choice) => choice.key === exerciseKey)?.loaded ?? false;
    // An unloaded exercise has no weight, so clear any weights typed for the previous choice.
    updateEntry(slot.slotKey, (entry) => ({
      exerciseKey,
      sets: loaded ? entry.sets : entry.sets.map((set) => ({ ...set, weight: "" })),
    }));
  }

  // Typed weights are converted so they keep meaning the same weight in the new unit.
  function switchUnits(next: PreferredUnits) {
    if (next === units) return;
    setEntries((current) =>
      Object.fromEntries(
        Object.entries(current).map(([slotKey, entry]) => [
          slotKey,
          { ...entry, sets: entry.sets.map((set) => ({ ...set, weight: convertWeightText(set.weight, units, next) })) },
        ]),
      ),
    );
    setUnits(next);
  }

  function updateSet(slotKey: string, index: number, changes: Parameters<typeof editSet>[1]) {
    setNeedsAmount(null);
    updateEntry(slotKey, (entry) => ({
      ...entry,
      sets: entry.sets.map((set, setIndex) => (setIndex === index ? editSet(set, changes) : set)),
    }));
  }

  // The last set stays: leaving it empty already skips the exercise.
  function removeSet(slotKey: string, index: number) {
    setNeedsAmount(null);
    updateEntry(slotKey, (entry) => ({ ...entry, sets: entry.sets.filter((_, setIndex) => setIndex !== index) }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(undefined);
    if (saveKey) {
      setKeySent(true);
      try {
        writeWorkoutDraft(window.localStorage, draftKey, { date, units, duration, entries, saveKey });
      } catch {
        // Without storage the key still lasts until the page is closed.
      }
    }
    let result: Awaited<ReturnType<typeof saveWorkoutLogAction>>;
    try {
      result = await saveWorkoutLogAction({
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
      clearWorkoutDraft(window.localStorage, draftKey);
    } catch {
      // Nothing to clear when storage is blocked.
    }
    // Both pages read their data on the server, so they show the new log when they open.
    if (initial.logId) router.push("/workouts?saved=updated");
    // The finish screen takes the form's place, so Back does not open an empty form.
    else router.replace(`/workouts/log/${result.logId}/done`);
  }

  return (
    <form className="mt-4 grid grid-cols-1 gap-4" onSubmit={submit}>
      {restored && (
        <div className="alert-warn flex flex-wrap items-center justify-between gap-3" role="status">
          <span>Restored your unsaved workout.</span>
          <button className="btn-secondary btn-sm" onClick={discardDraft} type="button">Discard draft</button>
        </div>
      )}
      <div className="grid grid-cols-2 items-end gap-4 sm:grid-cols-3">
        <label className="grid grid-cols-1 gap-1 font-semibold">
          Date
          <input className={fieldClass} onChange={(event) => setDate(event.target.value)} required suppressHydrationWarning type="date" value={date} />
        </label>
        <div className="order-last col-span-2 flex items-center gap-3 font-semibold sm:col-span-1 sm:grid sm:gap-1">
          <span id="weight-units-label">Weight units</span>
          <div aria-labelledby="weight-units-label" className="segmented w-fit" role="group">
            {(["metric", "imperial"] as const).map((option) => (
              <button
                aria-pressed={units === option}
                key={option}
                onClick={() => switchUnits(option)}
                type="button"
              >
                {weightUnit(option)}
              </button>
            ))}
          </div>
        </div>
        <label className="grid grid-cols-1 gap-1 font-semibold">
          Duration (minutes)
          <input autoComplete="off" className={fieldClass} inputMode="numeric" name="duration" onChange={(event) => setDuration(event.target.value)} type="text" value={duration} />
        </label>
      </div>

      <p className="text-muted">{fillNote}{hasHints && ` ${hintNote}`}</p>
      {/* Placeholder effort guidance pending qualified review (docs/PHASE3.md). */}
      <p className="tile px-3 py-2"><span className="font-semibold">How hard?</span> <span className="text-muted">End each set when you could do about 1–3 more good reps. Stop if form breaks down or anything hurts.</span></p>

      {slots.map((slot) => {
        const entry = entries[slot.slotKey];
        const choice = slot.choices.find((item) => item.key === entry.exerciseKey) ?? slot.choices[0];
        const amountLabel = choice.measure === "seconds" ? "Seconds" : "Reps";
        const weightLabel = `${choice.perDumbbell ? "Weight per dumbbell" : "Weight"} (${weightUnit(units)})`;
        const last = sessions?.[entry.exerciseKey];
        // Last time's numbers in the chosen unit. Shown as placeholders only, so they are never sent.
        const hints = last ? lastSessionSets(last, choice, units) : [];
        // One suggestion at most: reaching the top of the range comes before the stuck tip.
        const prompt = last ? progressionPrompt(last, choice, slot.plannedSets, units) ?? (earlier?.stuck.includes(entry.exerciseKey) ? stuckTip(choice) : null) : null;
        const swapId = `swap-${slot.slotKey}`;
        const swapping = swapSlot === slot.slotKey;
        return (
          <section aria-label={choice.name} className="card grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-8" key={slot.slotKey} tabIndex={-1}>
            <div className="min-w-0">
              <div className="flex items-start justify-between gap-3">
                <h2 className="section-title min-w-0 pt-2">{choice.name}</h2>
                {slot.choices.length > 1 && (
                  <button
                    aria-expanded={swapping}
                    aria-label={`Swap ${choice.name}`}
                    className="btn-ghost btn-sm -mr-3 shrink-0"
                    id={swapId}
                    onClick={() => setSwapSlot(swapping ? null : slot.slotKey)}
                    type="button"
                  >
                    <Icon name="swap" />
                    Swap
                  </button>
                )}
              </div>
              {swapping && (
                <div className="mb-3 mt-1 grid gap-2">
                  <p className="side-note">{swapNote}</p>
                  <ul className="grid gap-2">
                    {slot.choices.filter((item) => item.key !== choice.key).map((item) => (
                      <li key={item.key}>
                        <button
                          className="btn-secondary btn-sm !justify-start !text-left"
                          onClick={() => {
                            chooseExercise(slot, item.key);
                            setSwapSlot(null);
                            // The list goes away, so the focus goes back to its button.
                            document.getElementById(swapId)?.focus();
                          }}
                          type="button"
                        >
                          {item.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-muted">Plan: {slot.planText}</p>
              {choice.cue && <p className="mt-1 side-note italic"><span className="sr-only">Form tip: </span>{choice.cue}</p>}
              {sessions && <p className="mt-1 side-note">Last time: {last ? lastTimeText(last, choice.measure, units) : "not logged yet"}</p>}
              {prompt && <p className="mt-2 font-semibold">{prompt}</p>}
            </div>

            <div className="min-w-0">
              {/* The column names show once. Each field keeps its full name for screen readers. */}
              <div aria-hidden className={`${setRow} items-end`}>
                <span>Set</span>
                <span>{amountLabel}</span>
                {choice.loaded && <span>{choice.perDumbbell ? `${weightUnit(units)} per dumbbell` : weightLabel}</span>}
              </div>
              <ol className="mt-1 grid gap-2">
                {entry.sets.map((set, index) => {
                  const plates = choice.loaded && isBarbellExercise(choice.key) ? plateText(set.weight, units) : null;
                  const amountId = `${slot.slotKey}-${index}-amount`;
                  return (
                    <li className={`${setRow} items-center`} key={index}>
                      <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
                        <input
                          aria-label={`Set ${index + 1} done`}
                          checked={set.done ?? false}
                          className="tick"
                          onChange={(event) => {
                            const ticked = tickSet(set, event.target.checked);
                            setNeedsAmount(ticked ? null : amountId);
                            if (ticked) updateEntry(slot.slotKey, (current) => ({ ...current, sets: current.sets.map((item, setIndex) => (setIndex === index ? ticked : item)) }));
                            else document.getElementById(amountId)?.focus();
                          }}
                          type="checkbox"
                        />
                        {index + 1}
                      </label>
                      <input aria-label={`Set ${index + 1} ${amountLabel.toLowerCase()}`} autoComplete="off" className={fieldClass} id={amountId} inputMode="numeric" onChange={(event) => updateSet(slot.slotKey, index, { amount: event.target.value })} placeholder={hints[index]?.amount} type="text" value={set.amount} />
                      {choice.loaded && (
                        <input aria-label={`Set ${index + 1} ${weightLabel.toLowerCase()}`} autoComplete="off" className={fieldClass} inputMode="decimal" onChange={(event) => updateSet(slot.slotKey, index, { weight: event.target.value })} placeholder={hints[index]?.weight} type="text" value={set.weight} />
                      )}
                      {entry.sets.length > 1 && (
                        <button
                          aria-label={`Remove set ${index + 1}`}
                          className="btn-icon col-start-4"
                          onClick={(event) => {
                            // The button goes away, so the focus moves to its exercise.
                            event.currentTarget.closest("section")?.focus({ preventScroll: true });
                            removeSet(slot.slotKey, index);
                          }}
                          type="button"
                        >
                          <Icon className="size-4" name="close" />
                        </button>
                      )}
                      {needsAmount === amountId && <p className="col-span-full text-warn" role="status">Type your {amountLabel.toLowerCase()} first, then tick the set.</p>}
                      {plates && <p className="col-span-full side-note">{plates}</p>}
                    </li>
                  );
                })}
              </ol>
              <div className={`mt-2 flex flex-wrap items-center gap-2 ${last ? "" : "-ml-3"}`}>
                {last && (
                  <button
                    aria-label={`Use last time for ${choice.name}`}
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      setNeedsAmount(null);
                      updateEntry(slot.slotKey, (current) => ({ ...current, sets: fillFromLast(current.sets, hints) }));
                    }}
                    type="button"
                  >
                    Use last time
                  </button>
                )}
                {entry.sets.length < maxSetsPerExercise && (
                  <button
                    className="btn-ghost btn-sm"
                    onClick={() => updateEntry(slot.slotKey, (current) => ({ ...current, sets: [...current.sets, { ...blankSet }] }))}
                    type="button"
                  >
                    <Icon name="add" />
                    Add set
                  </button>
                )}
              </div>
            </div>
          </section>
        );
      })}

      {/* Save stays at the bottom of the screen, edge to edge, so a workout can be saved from anywhere in the form. */}
      <div className="sticky bottom-[var(--tab-bar-space)] z-10 -mx-4 grid gap-3 border-t border-line bg-page px-4 py-3 sm:-mx-5 sm:px-5 md:bottom-0">
        {error && <p className="alert-danger" role="alert">{error}</p>}
        <button className="btn-primary w-full md:w-fit" disabled={saving} type="submit">
          {saving ? "Saving…" : "Save workout"}
        </button>
      </div>
    </form>
  );
}
