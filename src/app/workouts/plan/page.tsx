import { AuthFrame } from "@/components/auth-frame";
import { BackLink } from "@/components/back-link";
import { TrainingPlanForm } from "@/components/training-plan-form";
import { trainingPlanData } from "@/lib/preferences";
import { requireUser } from "@/lib/supabase/auth";

export default async function TrainingPlanPage() {
  const { supabase } = await requireUser();
  const data = trainingPlanData(await supabase.from("user_preferences").select("experience, equipment, training_days").maybeSingle());

  return (
    <AuthFrame showNav>
      <BackLink href="/workouts">Back to Train</BackLink>
      <h1 className="page-title">Training plan</h1>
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
