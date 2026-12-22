import Link from "next/link";
import { AccountDraftSave } from "@/components/account-draft-save";
import { AuthFrame } from "@/components/auth-frame";
import { DashboardView } from "@/components/dashboard-view";
import { loadDashboard } from "@/lib/dashboard-data";
import { todayLine } from "@/lib/display-name";
import { requestClock } from "@/lib/request-clock";
import { isFirstVisit } from "@/lib/setup-steps";
import { requireUser } from "@/lib/supabase/auth";

export default async function DashboardPage() {
  const [{ supabase, user }, { today, now }] = await Promise.all([requireUser(), requestClock()]);
  const result = await loadDashboard(supabase, today, now);

  return (
    <AuthFrame showNav>
      <div className="flex items-center justify-between gap-4">
        <h1 className="page-title">Today</h1>
        {!(result.ok && isFirstVisit(result.setup)) && (
          <Link className="btn-secondary" href="/week">This week</Link>
        )}
      </div>
      <p className="mt-1 side-note">{todayLine(user.user_metadata, today)}</p>
      {/* Saves a guest draft from this browser after sign-in. Its action re-renders this page when it saves one. */}
      <AccountDraftSave />
      <DashboardView result={result} />
    </AuthFrame>
  );
}
