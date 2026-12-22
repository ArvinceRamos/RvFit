"use client";

import { useState, type ReactNode } from "react";
import { resetSwapAction, saveSwapAction } from "@/app/workouts/actions";
import { Icon } from "@/components/icon";
import { notSent } from "@/lib/not-sent";

export type SwapChoice = { key: string; label: string };

// An exercise of the plan (children: its name and sets) with Swap beside it. The other choices open under both.
export function SwapControl({ templateKey, slotKey, exerciseName, choices, isSwapped, children }: {
  templateKey: string;
  slotKey: string;
  exerciseName: string;
  choices: SwapChoice[];
  isSwapped: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setBusy(true);
    setError(undefined);
    const result = await action().catch(notSent);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOpen(false);
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">{children}</div>
        {(choices.length > 0 || isSwapped) && (
          <button aria-expanded={open} aria-label={`Swap ${exerciseName}`} className="btn-ghost btn-sm -mr-3 -mt-2 shrink-0" onClick={() => setOpen(!open)} type="button">
            <Icon name="swap" />
            Swap
          </button>
        )}
      </div>
      {open && (
        <ul className="grid gap-2">
          {isSwapped && (
            <li>
              <button className="btn-ghost btn-sm -ml-3" disabled={busy} onClick={() => run(() => resetSwapAction({ templateKey, slotKey }))} type="button">
                Reset to default
              </button>
            </li>
          )}
          {choices.map((choice) => (
            <li key={choice.key}>
              <button
                className="btn-secondary btn-sm !justify-start !text-left"
                disabled={busy}
                onClick={() => run(() => saveSwapAction({ templateKey, slotKey, exerciseKey: choice.key }))}
                type="button"
              >
                {choice.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p aria-live="polite" className="text-danger">{error}</p>}
    </div>
  );
}
