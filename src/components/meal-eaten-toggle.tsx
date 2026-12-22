"use client";

import { useId, useState, type ReactNode } from "react";
import { setMealEatenAction } from "@/app/meals/actions";

// "I ate this" for any saved meal. Future days cannot be ticked. The action re-renders the page, so the totals update.
// The whole row is the tap target: the meal's name (children), then its label and detail. Screen readers hear them after "Ate Meal 1".
// A tick is answered in the detail's place ("+32 g protein, 10 g to go"), so nothing on the page moves.
export function MealEatenToggle({ mealId, label, eaten, future, answer, detail, children }: {
  mealId: string;
  label: string;
  eaten: boolean;
  future: boolean;
  /** What this meal did for the day as it stands now (tickText). Shown only after a tick on this page. */
  answer: string;
  detail: ReactNode;
  children: ReactNode;
}) {
  const detailsId = useId();
  const [checked, setChecked] = useState(eaten);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  // The answer is kept when the page comes back with this meal in the day's totals. It goes away when the totals change
  // again, so an older row never shows an old "to go", and a screen reader does not hear it twice.
  const [ticked, setTicked] = useState(false);
  const [kept, setKept] = useState<string>();
  if (ticked && eaten) {
    setTicked(false);
    setKept(answer);
  } else if (kept !== undefined && eaten && kept !== answer) {
    setKept(undefined);
  }
  const shown = (eaten && checked && kept) || "";

  async function toggle(next: boolean) {
    setBusy(true);
    setError(undefined);
    setChecked(next);
    setKept(undefined);
    const result = await setMealEatenAction(mealId, next).catch(() => ({ ok: false, error: "The meal could not be updated. Please try again." }) as const);
    setBusy(false);
    if (!result.ok) {
      setChecked(!next);
      setError(result.error);
      return;
    }
    setTicked(next);
  }

  return (
    <span className="grid min-w-0 flex-1 gap-1">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 has-[:disabled]:cursor-not-allowed" title={future ? "You can tick this on the day." : undefined}>
        <input
          aria-describedby={detailsId}
          aria-label={`Ate ${label}`}
          checked={checked}
          className={`tick ${checked !== eaten || shown ? "tick-pop" : ""}`}
          disabled={busy || future}
          onChange={(event) => toggle(event.target.checked)}
          type="checkbox"
        />
        <span className="min-w-0 break-words" id={detailsId}>
          <span className="block font-semibold">{children}</span>
          <span className="block side-note">
            <span>{label}</span> · {shown ? <span aria-hidden className="font-semibold text-accent-text">{shown}</span> : detail}
          </span>
        </span>
      </label>
      {/* Always there, so a screen reader hears the answer once. The words in the row are hidden from it. */}
      <span className="sr-only" role="status">{shown}</span>
      {error && <span aria-live="polite" className="text-danger">{error}</span>}
    </span>
  );
}
