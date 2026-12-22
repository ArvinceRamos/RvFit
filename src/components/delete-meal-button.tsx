"use client";

import { useState } from "react";
import { deleteMealAction } from "@/app/meals/actions";
import { Icon } from "@/components/icon";
import { notSent } from "@/lib/not-sent";

// onDeleted lets a caller react; the action re-renders the page either way.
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
    return <button aria-label="Delete" className="btn-icon btn-icon-danger" onClick={() => setAsking(true)} title="Delete" type="button"><Icon className="size-5" name="delete" /></button>;
  }
  return (
    <div className="grid justify-items-end gap-1" role="group" aria-label="Confirm delete">
      <p className="font-semibold">Delete this meal?</p>
      <div className="flex gap-2">
        <button className="btn-danger-outline btn-sm" disabled={busy} onClick={confirmDelete} type="button">{busy ? "Deleting…" : "Yes"}</button>
        <button className="btn-ghost btn-sm" disabled={busy} onClick={() => { setAsking(false); setError(undefined); }} type="button">No</button>
      </div>
      {error && <p className="text-danger" role="alert">{error}</p>}
    </div>
  );
}
