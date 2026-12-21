"use client";

import { useState, type ReactNode } from "react";
import { setMealEatenAction } from "@/app/meals/actions";

// "I ate this" for any saved meal. Future days cannot be ticked. The action re-renders the page, so the totals update.
// The whole row is the tap target: children are the meal's name and calories.
export function MealEatenToggle({ mealId, label, eaten, future, children }: {
  mealId: string;
  label: string;
  eaten: boolean;
  future: boolean;
  children: ReactNode;
}) {
  const [checked, setChecked] = useState(eaten);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function toggle(next: boolean) {
    setBusy(true);
    setError(undefined);
    setChecked(next);
    const result = await setMealEatenAction(mealId, next).catch(() => ({ ok: false, error: "The meal could not be updated. Please try again." }) as const);
    setBusy(false);
    if (!result.ok) {
      setChecked(!next);
      setError(result.error);
    }
  }

  return (
    <span className="grid min-w-0 flex-1 gap-1">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 has-[:disabled]:cursor-not-allowed" title={future ? "You can tick this on the day." : undefined}>
        <input
          aria-label={`Ate ${label}`}
          checked={checked}
          className="size-5 shrink-0 cursor-pointer accent-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={busy || future}
          onChange={(event) => toggle(event.target.checked)}
          type="checkbox"
        />
        {children}
      </label>
      {error && <span aria-live="polite" className="text-xs text-danger">{error}</span>}
    </span>
  );
}
