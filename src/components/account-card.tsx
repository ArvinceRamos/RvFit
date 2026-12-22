"use client";

import { useState } from "react";
import { saveDisplayNameAction } from "@/app/profile/name-action";
import { maxDisplayNameLength } from "@/lib/display-name";
import { notSent } from "@/lib/not-sent";
import { LogoutButton } from "./logout-button";
import { ThemeToggle } from "./theme-toggle";

// Account details: the email (read only), an optional name used in the greeting on Today, day or night, and Log out.
export function AccountCard({ email, name }: { email: string; name: string }) {
  const [value, setValue] = useState(name);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setMessage(undefined);
    const result = await saveDisplayNameAction(value).catch(notSent);
    setSaving(false);
    if (!result.ok) {
      setMessage({ ok: false, text: result.error });
      return;
    }
    setMessage({ ok: true, text: "Name saved." });
  }

  return (
    <section className="card mt-5 md:mt-[30px]">
      <h2 className="section-title">Account</h2>
      <p className="mt-2 text-sm text-muted">Signed in as {email}</p>
      <form className="mt-3 max-w-sm" onSubmit={submit}>
        <label className="text-sm font-semibold" htmlFor="display-name">Name (optional)</label>
        <div className="mt-1 flex gap-2">
          <input
            aria-describedby="display-name-hint"
            autoComplete="given-name"
            className="field w-full min-w-0"
            id="display-name"
            maxLength={maxDisplayNameLength}
            name="name"
            onChange={(event) => setValue(event.target.value)}
            type="text"
            value={value}
          />
          <button className="btn-secondary shrink-0 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving} type="submit">
            {saving ? "Saving…" : "Save name"}
          </button>
        </div>
        <p className="mt-1 text-xs text-muted" id="display-name-hint">Used for the greeting on Today.</p>
        <div aria-live="polite">{message && <p className={`mt-3 ${message.ok ? "alert-success" : "alert-danger"}`}>{message.text}</p>}</div>
      </form>
      <div className="mt-4 max-w-sm border-t border-line pt-2">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <span className="text-sm font-semibold">Appearance</span>
          <ThemeToggle />
        </div>
        <div className="mt-1"><LogoutButton /></div>
      </div>
    </section>
  );
}
