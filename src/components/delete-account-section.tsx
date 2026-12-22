"use client";

import { useState } from "react";
import { deleteAccountAction } from "@/app/profile/delete-account-action";
import { notSent } from "@/lib/not-sent";

// The confirmation step is a second button, not a checkbox. On success the action signs out and
// goes to the home page, so this component only handles errors.
export function DeleteAccountSection() {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();

  async function confirmDelete() {
    if (deleting) return;
    setDeleting(true);
    setError(undefined);
    // With a lost reply nobody can tell whether the account is gone, so the message says how to check.
    const result = await deleteAccountAction().catch((error: unknown) => ({
      ...notSent(error),
      error: "Could not reach RvFit, so we cannot tell whether your account was deleted. Check your connection, then reload this page.",
    }));
    // Only reached when the deletion did not happen or did not answer.
    setDeleting(false);
    if (result && !result.ok) setError(result.error);
  }

  // Closed, it is one quiet row like the settings links above it, so it is easy to find but never the loudest thing on Me.
  if (!confirming) {
    return (
      <section aria-label="Delete account" className="card mt-5 !py-1 md:mt-[30px]">
        <button className="flex min-h-11 w-full items-center text-left font-semibold text-danger hover:underline" onClick={() => setConfirming(true)} type="button">
          Delete my account and data
        </button>
      </section>
    );
  }

  return (
    <section className="card card-danger mt-5 md:mt-[30px]">
      <h2 className="section-title">Delete my account and data</h2>
      <div className="mt-3 rounded-xl bg-danger-bg p-4" role="alertdialog" aria-labelledby="delete-account-title" aria-describedby="delete-account-detail">
        <p className="font-bold text-danger" id="delete-account-title">Delete everything?</p>
        <p className="mt-2 text-sm text-ink" id="delete-account-detail">
          This deletes your account and all your saved data: profile, calorie targets, weigh-ins, preferences, meals, workouts, steps, sleep, and other activity. It cannot be undone.
        </p>
        {error && <p className="mt-3 text-sm font-semibold text-danger" role="alert">{error}</p>}
        <div className="mt-4 flex flex-wrap gap-3">
          <button className="btn-danger" disabled={deleting} onClick={confirmDelete} type="button">
            {deleting ? "Deleting…" : "Delete everything"}
          </button>
          <button className="btn-secondary" disabled={deleting} onClick={() => { setConfirming(false); setError(undefined); }} type="button">
            Cancel
          </button>
        </div>
      </div>
    </section>
  );
}
