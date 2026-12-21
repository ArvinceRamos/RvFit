import { AuthFrame } from "@/components/auth-frame";
import { MealBuilder } from "@/components/meal-builder";
import { loadMealContext } from "@/lib/meal-context";
import { requestClock } from "@/lib/request-clock";
import { requireUser } from "@/lib/supabase/auth";

export default async function NewMealPage() {
  // The user's today, not the server's, so the form opens on the right date in every time zone.
  const [{ supabase }, { today }] = await Promise.all([requireUser(), requestClock()]);

  const { foods, suggestionContext, recentFoodIds, lastGrams } = await loadMealContext(supabase, { recentFoods: true });

  return (
    <AuthFrame showNav>
      <h1 className="page-title">Add food</h1>
      <MealBuilder
        foods={foods}
        lastGrams={lastGrams}
        recentFoodIds={recentFoodIds}
        suggestionContext={suggestionContext}
        initial={{ mealId: null, date: today, label: "", eaten: null, items: [] }}
      />
    </AuthFrame>
  );
}
