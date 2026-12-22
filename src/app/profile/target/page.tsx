import Link from "next/link";
import { AuthFrame } from "@/components/auth-frame";
import { BackLink } from "@/components/back-link";
import { CheckInCard } from "@/components/check-in-card";
import { ProfileForm } from "@/components/profile-form";
import { loadCheckInData } from "@/lib/check-in-data";
import { requestClock } from "@/lib/request-clock";
import { requireUser } from "@/lib/supabase/auth";
import { loadTargetForm } from "@/lib/target-data";

export default async function ChangeTargetPage() {
  const { supabase } = await requireUser();
  const { now, today } = await requestClock();
  const [data, checkInData] = await Promise.all([loadTargetForm(supabase), loadCheckInData(supabase, now, today)]);

  return (
    <AuthFrame showNav>
      <BackLink href="/profile">Back to Me</BackLink>
      <h1 className="page-title">Change target</h1>
      {data === "error" || checkInData === "error" ? (
        <p className="alert-danger mt-6" role="alert">Your target could not be loaded. Please try again.</p>
      ) : !data ? (
        // The profile and its age confirmation are created when the first target is saved.
        <p className="mt-6 text-muted">
          You do not have a saved target yet. <Link className="font-semibold text-ink underline" href="/start">Set up a target</Link>, then press Save to my account.
        </p>
      ) : (
        <>
          {checkInData && <CheckInCard checkIn={checkInData.checkIn} formBelow units={data.profile.units} />}
          <ProfileForm current={data.current} latestWeightKg={data.latestWeightKg} profile={data.profile} />
        </>
      )}
    </AuthFrame>
  );
}
