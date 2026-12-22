import Link from "next/link";
import { AccountDraftSave } from "@/components/account-draft-save";
import { AuthFrame } from "@/components/auth-frame";
import { DashboardView } from "@/components/dashboard-view";
import { WeekRecap, WeekStrip } from "@/components/week-strip";
import { loadDashboard } from "@/lib/dashboard-data";
import { formatShortDay } from "@/lib/calendar-date";
import { greeting, todayLine } from "@/lib/display-name";
import { requestClock } from "@/lib/request-clock";
import { isFirstVisit } from "@/lib/setup-steps";
import { requireUser } from "@/lib/supabase/auth";

export default async function DashboardPage() {
  const [{ supabase, user }, { today, now }] = await Promise.all([requireUser(), requestClock()]);
  const result = await loadDashboard(supabase, today, now);
  const hello = greeting(user.user_metadata);

  return (
    <AuthFrame showNav>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">Today</h1>
          {/* Phones have room for a short date beside the strip. */}
          <p className="mt-1 side-note break-words md:hidden">{hello && <span className="block">{hello}</span>}{formatShortDay(today)}</p>
          <p className="mt-1 side-note max-md:hidden">{todayLine(user.user_metadata, today)}</p>
        </div>
        {/* The strip has nothing to show on a first visit, beside "Your plan is ready", or when Today could not be read. */}
        {result.ok && !isFirstVisit(result.setup) && !result.planReady ? (
          <WeekStrip {...result.week} />
        ) : !(result.ok && isFirstVisit(result.setup)) && (
          <Link className="btn-secondary" href="/week">This week</Link>
        )}
      </div>
      {result.ok && result.recap && <WeekRecap text={result.recap} />}
      {/* Saves a guest draft from this browser after sign-in. Its action re-renders this page when it saves one. */}
      <AccountDraftSave />
      <DashboardView result={result} />
    </AuthFrame>
  );
}
