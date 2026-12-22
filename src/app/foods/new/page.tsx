import { AuthFrame } from "@/components/auth-frame";
import { BackLink } from "@/components/back-link";
import { OwnFoodPageForm } from "@/components/own-food-form";
import { requireUser } from "@/lib/supabase/auth";

export default async function NewFoodPage() {
  await requireUser();
  return (
    <AuthFrame showNav>
      <BackLink href="/foods">Back to Browse foods</BackLink>
      <h1 className="page-title">Add your own food</h1>
      <div className="mt-6"><OwnFoodPageForm food={null} /></div>
    </AuthFrame>
  );
}
