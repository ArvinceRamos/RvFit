"use client";

import { useState } from "react";
import { deleteMealAction } from "@/app/meals/actions";
import { notSent } from "@/lib/not-sent";

// onDeleted lets a caller react; the action re-renders the page either way.
const action = "inline-flex min-h-11 min-w-11 items-center justify-center px-2 text-sm font-semibold underline disabled:opacity-60";

export function DeleteMealButton({ mealId, onDeleted }: { mealId: string; onDeleted?: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function confirmDelete() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const result = await deleteMealAction(mealId).catch(notSent);
    if (!result.ok) {
      setBusy(false);
      setError(result.error);
      return;
    }
    onDeleted?.();
  }

  if (!asking) {
    return <button className={`${action} text-danger`} onClick={() => setAsking(true)} type="button">Delete</button>;
  }
  return (
    <div className="grid justify-items-end gap-1" role="group" aria-label="Confirm delete">
      <p className="text-sm font-semibold">Delete this meal?</p>
      <div className="flex gap-1">
        <button className={`${action} text-danger`} disabled={busy} onClick={confirmDelete} type="button">{busy ? "Deleting…" : "Yes"}</button>
        <button className={action} disabled={busy} onClick={() => { setAsking(false); setError(undefined); }} type="button">No</button>
      </div>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}
