import Link from "next/link";
import { AccountDraftSave } from "@/components/account-draft-save";
import { AuthFrame } from "@/components/auth-frame";
import { DashboardView } from "@/components/dashboard-view";
import { loadDashboard } from "@/lib/dashboard-data";
import { greeting } from "@/lib/display-name";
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
          <Link className="inline-flex min-h-11 items-center text-sm font-semibold underline" href="/week">This week</Link>
        )}
      </div>
      <p className="mt-1 text-sm text-muted">{greeting(user.user_metadata)}</p>
      {/* Saves a guest draft from this browser after sign-in. Its action re-renders this page when it saves one. */}
      <AccountDraftSave />
      <DashboardView result={result} />
    </AuthFrame>
  );
}
