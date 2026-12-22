import { AuthFrame } from "@/components/auth-frame";
import { BackLink } from "@/components/back-link";
import { FoodSettingsForm, type AvoidableFood } from "@/components/food-settings-form";
import { foodSettingsData } from "@/lib/preferences";
import { requireUser } from "@/lib/supabase/auth";

export default async function FoodSettingsPage() {
  const { supabase } = await requireUser();

  // Own foods are left out: they are never suggested, so there is nothing to avoid.
  const [catalog, saved, avoided] = await Promise.all([
    supabase.from("foods").select("id, name, role, preparation_state, diet_tags").is("owner_id", null).order("name"),
    supabase.from("user_preferences").select("allergy_tags").maybeSingle(),
    supabase.from("user_avoided_foods").select("food_id"),
  ]);
  const data = foodSettingsData(catalog, saved, avoided);

  return (
    <AuthFrame showNav>
      <BackLink href="/meals">Back to Food</BackLink>
      <h1 className="page-title">Food settings</h1>
      {data ? (
        <FoodSettingsForm foods={data.foods as AvoidableFood[]} initial={data.initial} offeredTags={data.offeredTags} />
      ) : (
        // No form after a failed read, so Save cannot overwrite real allergy data with blanks.
        <p className="alert-danger mt-6" role="alert">
          Your food settings could not be loaded. Nothing was changed. Please reload the page to try again.
        </p>
      )}
    </AuthFrame>
  );
}
