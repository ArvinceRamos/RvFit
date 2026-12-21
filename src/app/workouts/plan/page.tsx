import Link from "next/link";
import { AuthFrame } from "@/components/auth-frame";
import { TrainingPlanForm } from "@/components/training-plan-form";
import { trainingPlanData } from "@/lib/preferences";
import { requireUser } from "@/lib/supabase/auth";

export default async function TrainingPlanPage() {
  const { supabase } = await requireUser();
  const data = trainingPlanData(await supabase.from("user_preferences").select("experience, equipment, training_days").maybeSingle());

  return (
    <AuthFrame showNav>
      <Link className="text-sm font-semibold underline" href="/workouts">Back to Train</Link>
      <h1 className="mt-3 page-title">Training plan</h1>
      {data ? (
        <TrainingPlanForm initial={data.initial} isSaved={data.isSaved} />
      ) : (
        <p className="alert-danger mt-6" role="alert">
          Your training plan could not be loaded. Nothing was changed. Please reload the page to try again.
        </p>
      )}
    </AuthFrame>
  );
}
