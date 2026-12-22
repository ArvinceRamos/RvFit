// What the workout log form does to its sets, shared by the website and the phone app.
// Last time's numbers are shown as grey hints (placeholders) and are never part of these values,
// so an untouched set stays blank and the save skips it.
import type { SetFields } from "./log";

export const blankSet: SetFields = { amount: "", weight: "" };

// The tick only marks the user's place, so the first line says what is saved.
export const fillNote = "Fill in the sets you did and tick them off. Every set with numbers is saved. Empty sets are skipped.";
export const hintNote = "Grey numbers are from last time and are not saved.";
export const swapNote = "Only for this workout. Your plan stays the same.";

/** A typed change. A set without reps (or seconds) cannot be done, so clearing them takes the tick away. */
export function editSet(set: SetFields, changes: Partial<Pick<SetFields, "amount" | "weight">>): SetFields {
  const next = { ...set, ...changes };
  return next.amount.trim() === "" ? tickSet(next, false) : next;
}

/** Ticks or unticks a set. An empty set cannot be ticked: null, and the form asks for the reps instead. */
export function tickSet(set: SetFields, done: false): SetFields;
export function tickSet(set: SetFields, done: boolean): SetFields | null;
export function tickSet(set: SetFields, done: boolean): SetFields | null {
  const { amount, weight } = set;
  // No "done: false", so a set ticked and unticked again equals an untouched one and keeps no draft.
  if (!done) return { amount, weight };
  return amount.trim() === "" ? null : { amount, weight, done: true };
}

/** "Use last time": last session's sets, except that a set already ticked keeps its own numbers. */
export function fillFromLast(current: readonly SetFields[], last: readonly SetFields[]): SetFields[] {
  const length = Math.max(last.length, current.findLastIndex((set) => set.done) + 1);
  return Array.from({ length }, (_, index) => (current[index]?.done ? current[index] : last[index] ?? current[index]));
}
