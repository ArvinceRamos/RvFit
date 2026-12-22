import { describe, expect, it } from "vitest";
import { logSlots, planForLog, validateWorkoutLog, type SetFields } from "./log";
import { blankSet, editSet, fillFromLast, tickSet } from "./log-sets";
import { lastSessionSets, type LastSession } from "./progression";

const templateKey = "full-body-abc.beginner.gym";
const [slot] = logSlots(planForLog(templateKey, [])!, "a", new Map())!;
const last: LastSession = { performedOn: "2026-12-17", sets: [1, 2, 3].map((setNumber) => ({ setNumber, reps: 8, seconds: null, weightKg: 100 })) };
const hints = lastSessionSets(last, slot.choices[0], "metric");
const planned = (): SetFields[] => Array.from({ length: slot.plannedSets }, () => ({ ...blankSet }));
const save = (sets: SetFields[]) =>
  validateWorkoutLog(
    { logId: null, templateKey, dayKey: "a", date: "2026-12-22", duration: "", entries: [{ slotKey: slot.slotKey, exerciseKey: slot.plannedExerciseKey, sets }] },
    { units: "metric", swaps: [], savedExercises: new Map() },
  );
const savedSets = (sets: SetFields[]) => {
  const result = save(sets);
  return result.ok ? result.data.sets.map((set) => [set.reps, set.weight_kg]) : result.error;
};

describe("last time's grey numbers", () => {
  it("are not saved when nothing is typed, even after a tick is tried", () => {
    expect(hints).toHaveLength(3);
    const sets = planned();
    expect(tickSet(sets[0], true)).toBeNull();
    expect(savedSets(sets)).toBe("Enter at least one set.");
  });

  it("do not fill the gaps of a set that is partly typed, or the sets left empty", () => {
    const sets = planned();
    sets[0] = editSet(sets[0], { amount: "10" });
    expect(savedSets(sets)).toEqual([[10, null]]);
    sets[1] = editSet(sets[1], { weight: "90" });
    expect(savedSets(sets)).toMatch(/set 2: Enter reps\.$/);
  });

  it("are saved after Use last time", () => {
    expect(savedSets(fillFromLast(planned(), hints))).toEqual([[8, 100], [8, 100], [8, 100]]);
  });

  it("follow the kg/lb switch", () => {
    expect(lastSessionSets(last, slot.choices[0], "imperial")[0]).toEqual({ amount: "8", weight: "220.5" });
  });
});

describe("ticks", () => {
  it("mark a set without changing what is saved", () => {
    const typed = { amount: "8", weight: "100" };
    const ticked = tickSet(typed, true)!;
    expect(ticked).toEqual({ ...typed, done: true });
    expect(savedSets([ticked, typed])).toEqual([[8, 100], [8, 100]]);
    // The same as never ticked, so no draft is kept for it.
    expect(JSON.stringify(tickSet(ticked, false))).toBe(JSON.stringify(typed));
  });

  it("stay while a number is corrected and go when the reps are cleared", () => {
    const ticked: SetFields = { amount: "8", weight: "100", done: true };
    expect(editSet(ticked, { amount: "9" })).toEqual({ amount: "9", weight: "100", done: true });
    expect(editSet(ticked, { amount: " " })).toEqual({ amount: " ", weight: "100" });
  });

  it("keep a done set's own numbers when Use last time is pressed", () => {
    const done: SetFields = { amount: "12", weight: "90", done: true };
    expect(fillFromLast([done, { amount: "3", weight: "" }, blankSet], hints)).toEqual([done, hints[1], hints[2]]);
    // A done fourth set is kept, and an untouched fifth one goes, as before.
    expect(fillFromLast([blankSet, blankSet, blankSet, done, blankSet], hints)).toEqual([...hints, done]);
  });
});
