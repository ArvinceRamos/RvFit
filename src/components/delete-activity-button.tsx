"use client";

import { useState } from "react";
import { deleteActivityAction } from "@/app/dashboard/actions";
import { Icon } from "@/components/icon";

// Same Yes / No confirm as the meal and workout Delete buttons. The action re-renders Today.
export function DeleteActivityButton({ activityId, label }: { activityId: string; label: string }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function confirmDelete() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    // No connection throws instead of returning an error.
    const result = await deleteActivityAction(activityId).catch(() => ({ ok: false as const, error: "The activity could not be deleted. Please try again." }));
    if (!result.ok) {
      setBusy(false);
      setError(result.error);
    }
  }

  if (!asking) {
    return <button aria-label={`Delete ${label}`} className="btn-icon btn-icon-danger" onClick={() => setAsking(true)} title="Delete" type="button"><Icon className="size-5" name="delete" /></button>;
  }
  return (
    <div className="grid justify-items-end gap-1" role="group" aria-label="Confirm delete">
      <p className="font-semibold">Delete this activity?</p>
      <div className="flex gap-2">
        <button className="btn-danger-outline btn-sm" disabled={busy} onClick={confirmDelete} type="button">{busy ? "Deleting…" : "Yes"}</button>
        <button className="btn-ghost btn-sm" disabled={busy} onClick={() => { setAsking(false); setError(undefined); }} type="button">No</button>
      </div>
      {error && <p className="text-danger" role="alert">{error}</p>}
    </div>
  );
}
