"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { GUEST_DRAFT_STORAGE_KEY } from "@/lib/guest-draft";
import { authCookieNames, expiredCookie, isSessionMissing } from "@/lib/log-out";
import { MEAL_DRAFTS_STORAGE_KEY } from "@/lib/meal-form";
import { WORKOUT_DRAFTS_STORAGE_KEY } from "@/lib/workout-draft";

const defaultClassName = "mt-6 rounded-lg border border-edge bg-field px-4 py-3 font-semibold hover:bg-line";

export function LogoutButton({ className = defaultClassName }: { className?: string }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function logOut() {
    if (pending) return;
    setPending(true);
    setFailed(false);
    // supabase-js is loaded only when someone logs out, so it stays out of every page's first download.
    let error: unknown;
    try {
      const { createClient } = await import("@/lib/supabase/client");
      ({ error } = await createClient().auth.signOut());
    } catch (loadError) {
      error = loadError;
    }
    if (isSessionMissing(error)) {
      // Already logged out elsewhere (for example in the phone app): only the cookies are left. See src/lib/log-out.ts.
      try {
        for (const name of authCookieNames(document.cookie)) document.cookie = expiredCookie(name);
        error = null;
      } catch {
        // Cookies are blocked, so they cannot be cleared: say Try again.
      }
    }
    if (error) {
      // The session is still active, so say so instead of pretending the user is logged out.
      setPending(false);
      setFailed(true);
      return;
    }
    // Any unsaved guest calculation (age, height, weight), meal or workout should not stay behind on a shared device.
    try {
      window.localStorage.removeItem(GUEST_DRAFT_STORAGE_KEY);
      window.localStorage.removeItem(MEAL_DRAFTS_STORAGE_KEY);
      window.localStorage.removeItem(WORKOUT_DRAFTS_STORAGE_KEY);
    } catch {
      // Storage can be blocked; nothing else to clear.
    }
    // A full page load, not router.replace + refresh: the refresh re-rendered the old signed-in page and left a blank screen.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- the hard load is deliberate
    window.location.assign("/login");
  }

  return (
    <>
      <button aria-busy={pending} className={`${className} disabled:opacity-60`} disabled={pending} onClick={logOut} type="button">
        <Icon name="log-out" />
        {pending ? "Logging out…" : "Log out"}
      </button>
      {failed && <span className="sr-only" role="alert">Could not log out. Check your connection and try again.</span>}
      {failed && <span aria-hidden className="text-xs text-danger">Try again</span>}
    </>
  );
}
