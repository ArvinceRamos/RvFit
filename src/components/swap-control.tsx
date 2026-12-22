"use client";

import { useState } from "react";
import { resetSwapAction, saveSwapAction } from "@/app/workouts/actions";
import { Icon } from "@/components/icon";
import { notSent } from "@/lib/not-sent";

export type SwapChoice = { key: string; label: string };

export function SwapControl({ templateKey, slotKey, choices, isSwapped }: {
  templateKey: string;
  slotKey: string;
  choices: SwapChoice[];
  isSwapped: boolean;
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

  if (choices.length === 0 && !isSwapped) return null;

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-start gap-2">
        {choices.length > 0 && (
          <details onToggle={(event) => setOpen(event.currentTarget.open)} open={open}>
            {/* -ml-3 lines the icon up with the exercise's name. */}
            <summary className="btn-ghost btn-sm -ml-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden"><Icon name="swap" />Swap</summary>
            <ul className="grid gap-2 pb-2">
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
          </details>
        )}
        {isSwapped && (
          <button
            className="btn-ghost btn-sm"
            disabled={busy}
            onClick={() => run(() => resetSwapAction({ templateKey, slotKey }))}
            type="button"
          >
            Reset to default
          </button>
        )}
      </div>
      {error && <p aria-live="polite" className="text-danger">{error}</p>}
    </div>
  );
}
