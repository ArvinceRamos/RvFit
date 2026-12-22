import { notFound } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { BackLink } from "@/components/back-link";
import { DeleteFoodButton, OwnFoodPageForm } from "@/components/own-food-form";
import { loadOwnFood } from "@/lib/own-foods-service";
import { requireUser } from "@/lib/supabase/auth";

export default async function EditFoodPage({ params }: PageProps<"/foods/[id]">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  // Row-level security means only the owner can read it. A catalog food has no edit page.
  const food = await loadOwnFood(supabase, id);
  if (!food) notFound();

  return (
    <AuthFrame showNav>
      <BackLink href="/foods">Back to Browse foods</BackLink>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="page-title">Edit food</h1>
        {food !== "error" && <DeleteFoodButton foodId={food.id} />}
      </div>
      <div className="mt-6">
        {food === "error" ? <p className="alert-danger" role="alert">This food could not be loaded. Please try again.</p> : <OwnFoodPageForm food={food} />}
      </div>
    </AuthFrame>
  );
}
