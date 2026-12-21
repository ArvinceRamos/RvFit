"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { acceptCheckInAction } from "@/app/profile/actions";
import { FailedText } from "@/components/failed-block";
import type { CheckIn } from "@/lib/check-in";
import { nextStepFailed, nextSteps, shownStep } from "@/lib/next-step";
import { notNow, notNowSnapshot, subscribeNotNow } from "@/lib/not-now";
import { formatKcal } from "@/lib/remaining-format";
import type { SetupFlags } from "@/lib/setup-steps";

// Today's next-step slot: one setup step or one check-in message, or nothing. A target changes only on Yes.
export function NextStepCard({ setup, checkIn, className = "" }: { setup: SetupFlags; checkIn: CheckIn | null | "error"; className?: string }) {
  // Nothing is drawn until this browser's "Not now" choices are read, so a hidden step never flashes.
  const hidden = useSyncExternalStore(subscribeNotNow, notNowSnapshot, () => null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  // Kept after the save, so the confirmation stays while Today loads the new target.
  const [savedKcal, setSavedKcal] = useState<number>();
  const next = shownStep(nextSteps(setup, checkIn), hidden === null ? null : hidden.split(" "));
  const failed = hidden !== null && nextStepFailed(setup, checkIn);
  if (!next && !failed && savedKcal === undefined) return null;

  async function accept(kcal: number) {
    if (saving) return;
    setSaving(true);
    setError(undefined);
    const result = await acceptCheckInAction(kcal).catch(() => ({ ok: false as const, error: "Your target could not be saved. Please try again." }));
    setSaving(false);
    if (result.ok) setSavedKcal(result.kcal);
    else setError(result.error);
  }

  let body: React.ReactNode = null;
  if (savedKcal !== undefined) {
    body = <p className="alert-success mt-3" role="status">New target saved: {formatKcal(savedKcal)} a day.</p>;
  } else if (next) {
    body = (
      <>
        {next.kind === "setup" ? (
          <>
            <p className="mt-3 font-semibold">{next.step.title}</p>
            <p className="mt-1 text-sm text-muted">{next.step.detail}</p>
          </>
        ) : (
          <p className="mt-3">{next.message}</p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {next.kind === "setup" && <Link className="btn-secondary" href={next.step.href}>{next.step.action}</Link>}
          {next.kind === "try" && (
            <button className="btn-secondary" disabled={saving} onClick={() => accept(next.suggestedKcal)} type="button">{saving ? "Saving…" : "Yes"}</button>
          )}
          <button className="btn-ghost" disabled={saving} onClick={() => notNow(next.key)} type="button">Not now</button>
          {next.kind !== "setup" && <Link className="inline-flex min-h-11 items-center px-2 text-sm font-semibold underline" href="/progress#check-in">See why</Link>}
        </div>
        {error && <p className="alert-danger mt-3" role="alert">{error}</p>}
      </>
    );
  } else {
    body = <FailedText what="Your next step" />;
  }

  return (
    <section aria-labelledby="next-step-title" className={`card ${className}`}>
      <h2 className="section-title" id="next-step-title">Next step</h2>
      {body}
    </section>
  );
}
