"use client";

import { useState } from "react";
import { copyMealToDateAction } from "@/app/meals/actions";
import { Icon } from "@/components/icon";
import { localToday } from "@/lib/calendar-date";
import { notSent } from "@/lib/not-sent";
import { formatKcal } from "@/lib/remaining-format";
import type { UsualMeal } from "@/lib/usual-meals";

// "Log again" on Today: one tap saves a usual meal for today, ticked as eaten like Add food, with the amounts of the
// last time. The date is read at the tap, so a page left open overnight does not save to yesterday. The action re-renders the page, so the meal moves up into the list. It stays mounted for its message.
export function LogAgain({ meals }: { meals: UsualMeal[] }) {
  const [savingId, setSavingId] = useState<string>();
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  async function log(meal: UsualMeal) {
    if (savingId) return;
    setSavingId(meal.mealId);
    setMessage(undefined);
    const result = await copyMealToDateAction(meal.mealId, localToday(), true).catch(notSent);
    setSavingId(undefined);
    setMessage(result.ok ? { ok: !result.warning, text: result.warning ?? `Logged as ${result.label}.` } : { ok: false, text: result.error });
  }

  if (meals.length === 0 && !message) return null;
  return (
    <div className="mt-2 border-t border-line pt-3">
      {meals.length > 0 && (
        <>
          <h3 className="side-note">Log again</h3>
          <ul className="grid">
            {meals.map((meal) => (
              <li key={meal.mealId}>
                <button
                  aria-label={`Log ${meal.name} again, ${formatKcal(meal.kcal)}`}
                  className="group flex min-h-13 w-full items-center gap-3 text-left disabled:opacity-60"
                  disabled={savingId !== undefined}
                  onClick={() => log(meal)}
                  type="button"
                >
                  <span className="grid size-[1.375rem] shrink-0 place-items-center rounded-full border border-btn2-edge text-accent-text group-hover:border-btn2-edge-hover"><Icon className="size-3.5" name="add" /></span>
                  <span className="min-w-0 flex-1 break-words">
                    <span className="block font-semibold">{meal.name}</span>
                    <span className="block side-note">{savingId === meal.mealId ? "Logging…" : formatKcal(meal.kcal)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {message && <p className={message.ok ? "side-note" : "text-danger"} role={message.ok ? "status" : "alert"}>{message.text}</p>}
    </div>
  );
}
