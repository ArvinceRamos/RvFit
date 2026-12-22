import Link from "next/link";
import { Icon } from "@/components/icon";
import { AuthFrame } from "@/components/auth-frame";
import { FoodSearchInput, type SuggestableFood } from "@/components/food-autocomplete";
import {
  escapeLikePattern,
  foodPageSize,
  foodKind,
  foodRoles,
  foodsHref,
  formatFiber,
  formatMeasures,
  preparationStates,
  readFoodFilters,
  searchStem,
  roleLabels,
  stateLabels,
} from "@/lib/food-catalog";
import { requireUser } from "@/lib/supabase/auth";

const savedNotices: Record<string, string> = { food: "Food saved.", deleted: "Food deleted." };

export default async function FoodsPage({ searchParams }: PageProps<"/foods">) {
  const { supabase } = await requireUser();

  const params = await searchParams;
  const filters = readFoodFilters(params);
  const savedNotice = typeof params.saved === "string" ? savedNotices[params.saved] : undefined;

  let query = supabase
    .from("foods")
    .select(
      "id, name, role, preparation_state, kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g, fiber_g_per_100g, owner_id, food_measures(label, grams)",
      { count: "exact" },
    )
    .eq("deleted", false)
    // The user's own foods first: catalog foods have no owner.
    .order("owner_id", { nullsFirst: false })
    .order("name")
    .range(0, filters.limit - 1);
  // Same plural handling as the type-ahead, so "eggs" finds "Egg".
  if (filters.q) query = query.ilike("name", `%${escapeLikePattern(searchStem(filters.q))}%`);
  if (filters.role) query = query.eq("role", filters.role);
  if (filters.state) query = query.eq("preparation_state", filters.state);
  // The filtered list, and every name for the search box's type-ahead, load together.
  const [{ data: foods, error, count }, { data: suggestionFoods }] = await Promise.all([
    query,
    supabase.from("foods").select("id, name, role, preparation_state, owner_id").eq("deleted", false).order("name"),
  ]);
  const total = count ?? foods?.length ?? 0;

  return (
    <AuthFrame showNav>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="page-title">Browse foods</h1>
        <Link className="btn-secondary" href="/foods/new"><Icon name="add" />Add your own food</Link>
      </div>
      {savedNotice && <p className="alert-success mt-4" role="status">{savedNotice}</p>}
      <p className="mt-3 side-note">Nutrition values are per 100 g, from USDA FoodData Central. Your own foods come first, with your numbers.</p>

      <div className="mt-8 grid items-start gap-4 md:gap-6 lg:grid-cols-[320px_1fr]">
      <form className="card grid gap-4 lg:sticky lg:top-20" method="get">
        <div>
          <FoodSearchInput foods={(suggestionFoods ?? []).map(({ owner_id, ...food }) => ({ ...food, own: owner_id !== null })) as SuggestableFood[]} initialValue={filters.q} />
        </div>
        <label className="grid gap-1 font-semibold">
          Role
          <select className="field" defaultValue={filters.role ?? ""} name="role">
            <option value="">All roles</option>
            {foodRoles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
          </select>
        </label>
        <label className="grid gap-1 font-semibold">
          Raw or cooked
          <select className="field" defaultValue={filters.state ?? ""} name="state">
            <option value="">All</option>
            {preparationStates.map((state) => <option key={state} value={state}>{stateLabels[state]}</option>)}
          </select>
        </label>
        <div className="flex items-center gap-4">
          <button className="btn-primary" type="submit">Search</button>
          <Link className="btn-ghost" href="/foods">Clear</Link>
        </div>
      </form>

      <div>
      {error ? (
        <p className="alert-danger" role="alert">The food library could not be loaded. Please try again.</p>
      ) : foods.length === 0 ? (
        <p className="text-muted">No foods match your search. You can add your own.</p>
      ) : (
        <>
          <p aria-live="polite" className="side-note">Showing {foods.length} of {total} {total === 1 ? "food" : "foods"}</p>
          <ul className="mt-3 grid gap-3">
            {foods.map((food) => {
              const own = food.owner_id !== null;
              const measures = formatMeasures(food.food_measures.map((measure) => ({ label: measure.label, grams: Number(measure.grams) })));
              return (
                <li className="card" key={food.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="break-words font-medium">{food.name}</h2>
                      <p className="mt-1 side-note">{foodKind({ role: food.role, preparation_state: food.preparation_state, own })}</p>
                    </div>
                    {own && <Link aria-label={`Edit ${food.name}`} className="btn-icon -my-2 -mr-2" href={`/foods/${food.id}`} title="Edit"><Icon className="size-5" name="edit" /></Link>}
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
                    <div><dt className="side-note">Calories</dt><dd className="font-semibold">{Math.round(Number(food.kcal_per_100g))} kcal</dd></div>
                    <div><dt className="side-note">Protein</dt><dd className="font-semibold">{Number(food.protein_g_per_100g).toFixed(1)} g</dd></div>
                    <div><dt className="side-note">Carbs</dt><dd className="font-semibold">{Number(food.carbs_g_per_100g).toFixed(1)} g</dd></div>
                    <div><dt className="side-note">Fat</dt><dd className="font-semibold">{Number(food.fat_g_per_100g).toFixed(1)} g</dd></div>
                    <div><dt className="side-note">Fiber</dt><dd className="font-semibold">{formatFiber(food.fiber_g_per_100g === null ? null : Number(food.fiber_g_per_100g))}</dd></div>
                  </dl>
                  {!own && (
                    <p className="mt-3 side-note">
                      {measures ? `Common measures: ${measures}` : "No common measures listed. Use grams."}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {total > foods.length && (
            <Link className="btn-secondary mt-4" href={foodsHref(filters, filters.limit + foodPageSize)}>
              Show more
            </Link>
          )}
        </>
      )}
      </div>
      </div>
    </AuthFrame>
  );
}
