import { useId, useState } from "react";
import Link from "next/link";
import { formatMeasures, stateLabels } from "@/lib/food-catalog";
import { describeNutrition, isCalendarDate, itemNutrition } from "@/lib/meal";
import type { BuilderFood } from "@/lib/meal-foods";
import { allergenNotice } from "@/lib/preferences";
import { describeRemaining } from "@/lib/remaining-format";
import type { Remaining, RoleSuggestions, SuggestionRole } from "@/lib/suggestions";
import { formatCalendarDate } from "@/lib/workouts/format";

export type SuggestionsView =
  | { state: "no-target" }
  | { state: "error" }
  | { state: "no-date" }
  | { state: "loading" }
  // afterPlanned: the date has meals saved but not eaten yet, and they are already taken off.
  | { state: "ready"; afterPlanned: boolean; remaining: Remaining; suggestions: RoleSuggestions<BuilderFood>[] };

const roleHeadings: Record<SuggestionRole, { title: string; macro: string }> = {
  protein: { title: "Protein foods", macro: "protein" },
  carb: { title: "Carb foods", macro: "carbs" },
  fat: { title: "Fat foods", macro: "fat" },
};

export function SuggestionsPanel({ view, date, onAdd }: { view: SuggestionsView; date: string; onAdd: (food: BuilderFood) => void }) {
  // Phones start with the food list folded so Save is not buried under it. Desktop always shows it.
  const [showFoods, setShowFoods] = useState(false);
  const foodsId = useId();
  return (
    <section className="rounded-xl border border-line bg-card p-5">
      <h2 className="section-title">{view.state === "ready" && view.afterPlanned ? "Left after planned meals" : "Left for the day"}</h2>
      <p className="mt-1 text-sm text-muted">
        Your target for {isCalendarDate(date) ? formatCalendarDate(date) : "this date"}, minus every meal saved for it (planned ones too) and the foods in this meal.
      </p>

      {view.state === "no-target" && (
        <p className="mt-4 text-sm text-muted">
          Suggestions need a saved calorie target. <Link className="font-semibold underline" href="/start">Set up a target</Link>, then save it to your account.
        </p>
      )}
      {view.state === "no-date" && <p className="mt-4 text-sm text-muted">Choose a date to see what is left for that day.</p>}
      {view.state === "error" && <p className="alert-danger mt-4" role="alert">Suggestions are not available right now. Please try again.</p>}
      {view.state === "loading" && <p className="mt-4 text-sm text-muted" role="status">Loading the day&apos;s totals…</p>}

      {view.state === "ready" && (
        <>
          {/* Calories and protein first, carbs, fat and fiber second. */}
          <dl className="mt-4 grid grid-cols-2 gap-4">
            <div><dt className="text-sm text-muted">Calories</dt><dd className="text-lg font-bold tabular-nums">{describeRemaining(view.remaining.kcal, "kcal")}</dd></div>
            <div><dt className="text-sm text-muted">Protein</dt><dd className="text-lg font-bold tabular-nums">{describeRemaining(view.remaining.protein_g, "g")}</dd></div>
          </dl>
          <dl className="mt-3 grid grid-cols-3 gap-4 text-sm">
            <div><dt className="text-muted">Carbs</dt><dd className="font-semibold tabular-nums">{describeRemaining(view.remaining.carbs_g, "g")}</dd></div>
            <div><dt className="text-muted">Fat</dt><dd className="font-semibold tabular-nums">{describeRemaining(view.remaining.fat_g, "g")}</dd></div>
            <div><dt className="text-muted">Fiber</dt><dd className="font-semibold tabular-nums">{view.remaining.fiber_g === null ? "Incomplete" : describeRemaining(view.remaining.fiber_g, "g")}</dd></div>
          </dl>
          {view.remaining.fiber_g === null && <p className="mt-3 text-sm text-muted">Some foods have no fiber listed, so the remaining fiber is not shown.</p>}

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <h2 className="section-title">Suggested foods</h2>
            <button aria-controls={foodsId} aria-expanded={showFoods} className="btn-secondary btn-sm lg:hidden" onClick={() => setShowFoods((shown) => !shown)} type="button">
              {showFoods ? "Hide suggestions" : "Show suggestions"}
            </button>
          </div>
          <div className={showFoods ? "" : "hidden lg:block"} id={foodsId}>
            <p className="mt-1 text-sm text-muted">These are foods to consider, not amounts. Add one, then enter how much you eat.</p>
            <div className="mt-4 grid gap-6">
              {view.suggestions.map((group) => (
                <div key={group.role}>
                  <h3 className="font-bold">{roleHeadings[group.role].title}</h3>
                  {group.status === "met" && (
                    <p className="mt-2 text-sm text-muted">
                      {group.remaining_g === 0 ? `Your ${roleHeadings[group.role].macro} target is reached.` : `You are over your ${roleHeadings[group.role].macro} target, so none are suggested.`}
                    </p>
                  )}
                  {group.status === "none_available" && <p className="mt-2 text-sm text-muted">No matching suggestion is available.</p>}
                  {group.status === "suggestions" && (
                    <ul className="mt-2 grid gap-3">
                      {group.foods.map(({ food, macro_g_per_kcal }) => {
                        const measures = formatMeasures(food.measures);
                        return (
                          <li className="tile p-3" key={food.id}>
                            <div className="flex items-start justify-between gap-3">
                              <p className="min-w-0 font-semibold">{food.name} <span className="text-sm font-normal text-muted">({stateLabels[food.preparation_state]})</span></p>
                              <button aria-label={`Add ${food.name}`} className="btn-secondary btn-sm shrink-0" onClick={() => onAdd(food)} type="button">Add</button>
                            </div>
                            <p className="mt-1 text-sm text-muted">{(macro_g_per_kcal * 100).toFixed(1)} g {roleHeadings[group.role].macro} per 100 kcal</p>
                            <p className="mt-1 text-sm text-muted">Per 100 g: {describeNutrition(itemNutrition(food.nutrition, 100))}</p>
                            <p className="mt-1 text-sm text-muted">{measures ? `Common measures: ${measures}` : "No common measures listed. Use grams."}</p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-6 text-sm text-muted">Suggestions skip foods that match the allergies and avoided foods saved in your <Link className="font-semibold underline" href="/meals/settings">food settings</Link>. {allergenNotice}</p>
          </div>
        </>
      )}
    </section>
  );
}
