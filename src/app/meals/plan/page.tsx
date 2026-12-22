import Link from "next/link";
import { AuthFrame } from "@/components/auth-frame";
import { BackLink } from "@/components/back-link";
import { MealPlannerForm } from "@/components/meal-planner-form";
import { loadMealContext } from "@/lib/meal-context";
import { plannerGroups } from "@/lib/meal-planner";
import { isExcluded } from "@/lib/suggestions";
import { requireUser } from "@/lib/supabase/auth";

export default async function MealPlanPage() {
  const { supabase } = await requireUser();

  const { foods, suggestionContext: context, lastGrams } = await loadMealContext(supabase, { recentFoods: true });

  let body: React.ReactNode;
  if (context.status === "error") {
    // Without saved allergies and avoided foods, show nothing rather than unfiltered foods.
    body = <p className="alert-danger mt-6" role="alert">Your food settings could not be loaded. Please try again.</p>;
  } else if (!context.target) {
    body = (
      <p className="mt-6 side-note">
        Meal plans need a saved calorie target. <Link className="font-semibold underline" href="/start">Set up a target</Link>, then save it to your account.
      </p>
    );
  } else {
    const exclusions = { allergyTags: context.allergyTags, avoidedFoodIds: context.avoidedFoodIds };
    // Excluded foods are never offered, so they cannot be picked.
    const plannerFoods = foods.filter(
      (food) => (plannerGroups as readonly string[]).includes(food.role) && !isExcluded(food, exclusions),
    );
    body = <MealPlannerForm exclusions={exclusions} foods={plannerFoods} recentFoodIds={Object.keys(lastGrams)} target={context.target} />;
  }

  return (
    <AuthFrame showNav>
      <BackLink href="/meals?view=upcoming">Back to Food</BackLink>
      <h1 className="page-title">Plan meals</h1>
      <p className="mt-2 max-w-prose text-muted">
        Pick the foods you have. The plan fits your saved target as closely as these foods allow. It is a starting estimate, not a promise.
      </p>
      {body}
    </AuthFrame>
  );
}
