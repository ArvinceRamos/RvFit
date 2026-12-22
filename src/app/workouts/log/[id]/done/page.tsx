import type { Metadata } from "next";
import { AuthFrame } from "@/components/auth-frame";
import { FinishView } from "@/components/finish-view";
import { loadFinish } from "@/lib/finish-data";
import { requestClock } from "@/lib/request-clock";
import { requireUser } from "@/lib/supabase/auth";

// The title is what a screen reader hears when this page opens after Save.
export const metadata: Metadata = { title: "Workout done · RvFit" };

// Opened once by the log form after a new workout. It only reads, so a reload or the Back button changes nothing.
export default async function WorkoutDonePage({ params }: PageProps<"/workouts/log/[id]/done">) {
  const [{ id }, { supabase }, { today }] = await Promise.all([params, requireUser(), requestClock()]);
  const result = await loadFinish(supabase, id, today);
  return (
    <AuthFrame showNav>
      <FinishView result={result} />
    </AuthFrame>
  );
}
