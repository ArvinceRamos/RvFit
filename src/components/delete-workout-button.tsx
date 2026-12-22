"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteWorkoutLogAction } from "@/app/workouts/actions";
import { Icon } from "@/components/icon";
import { notSent } from "@/lib/not-sent";
import { clearWorkoutDraft } from "@/lib/workout-draft";

// On the page of a saved workout. Asks first, then goes back to Train.
export function DeleteWorkoutButton({ logId, draftKey }: { logId: string; draftKey: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function confirmDelete() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const result = await deleteWorkoutLogAction(logId).catch(notSent);
    if (!result.ok) {
      setBusy(false);
      setError(result.error);
      return;
    }
    try {
      clearWorkoutDraft(window.localStorage, draftKey);
    } catch {
      // Nothing to clear when storage is blocked.
    }
    router.replace("/workouts?saved=deleted");
  }

  if (!asking) {
    return (
      <button className="btn-ghost btn-sm -mr-3" onClick={() => setAsking(true)} type="button">
        <Icon name="delete" />
        Delete
      </button>
    );
  }
  return (
    <div aria-label="Confirm delete" className="grid gap-1" role="group">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold">Delete this workout?</p>
        <button className="btn-danger-outline btn-sm" disabled={busy} onClick={confirmDelete} type="button">{busy ? "Deleting…" : "Yes"}</button>
        <button className="btn-ghost btn-sm" disabled={busy} onClick={() => { setAsking(false); setError(undefined); }} type="button">No</button>
      </div>
      {error && <p className="text-danger" role="alert">{error}</p>}
    </div>
  );
}
