"use client";

import { Icon } from "@/components/icon";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { loadDayTotalsAction, saveMealAction } from "@/app/meals/actions";
import type { DayTotalsResult } from "@/lib/meal-days-data";
import { FoodAutocomplete } from "@/components/food-autocomplete";
import { OwnFoodForm } from "@/components/own-food-form";
import { SuggestionsPanel, type SuggestionsView } from "@/components/suggestions-panel";
import { foodState } from "@/lib/food-catalog";
import { addTotals, describeItemNutrition, isCalendarDate, itemNutrition, mealFormEaten, mealTotals } from "@/lib/meal";
import type { SuggestionContext } from "@/lib/meal-context";
import type { BuilderFood } from "@/lib/meal-foods";
import {
  clearMealDraft,
  draftItems,
  formItemGrams,
  gramsUnit,
  mealBaseline,
  mealDraftKey,
  mealLine,
  newFormItem,
  readMealDraft,
  sameDraft,
  savedMealView,
  toDraft,
  writeMealDraft,
  type MealDraft,
  type MealFormItem,
} from "@/lib/meal-form";
import { firstFreeMealLabel, mealLabels, takenMealLabels } from "@/lib/meal-slots";
import { localToday } from "@/lib/calendar-date";
import { notSent } from "@/lib/not-sent";
import { formatGrams, formatKcal } from "@/lib/remaining-format";
import { remainingTargets, suggestFoodsByRole } from "@/lib/suggestions";

export type MealBuilderInitial = {
  mealId: string | null;
  date: string;
  label: string;
  // The saved tick when editing; null for a new meal.
  eaten: boolean | null;
  items: { foodId: string; grams: number }[];
};

const fieldClass = "field";


function readDraft(key: string, foodsById: Map<string, BuilderFood>): MealDraft | null {
  try {
    return readMealDraft(window.localStorage, key, foodsById);
  } catch {
    return null;
  }
}

function ItemCard({ item, focus, onChange, onRemove }: {
  item: MealFormItem;
  // A food just added. The focus goes to its amount when that is blank, otherwise to the card, so a
  // phone does not open its keyboard over an amount that is already filled in.
  focus: boolean;
  onChange: (changes: Partial<Pick<MealFormItem, "amount" | "unit">>) => void;
  onRemove: () => void;
}) {
  const card = useRef<HTMLLIElement>(null);
  const amount = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus) (amount.current?.value === "" ? amount : card).current?.focus();
  }, [focus]);
  const grams = formItemGrams(item);
  return (
    <li aria-label={item.food.name} className="card scroll-mb-32" ref={card} tabIndex={-1}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold">{item.food.name} <span className="side-note">({foodState(item.food)})</span></p>
        <button aria-label={`Remove ${item.food.name}`} className="btn-icon btn-icon-danger -my-2 -mr-2" onClick={onRemove} title="Remove" type="button"><Icon className="size-5" name="close" /></button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="grid min-w-0 gap-1 font-semibold">
          Amount
          <input className={`${fieldClass} w-full min-w-0`} inputMode="decimal" onChange={(event) => onChange({ amount: event.target.value })} ref={amount} type="text" value={item.amount} />
        </label>
        <label className="grid min-w-0 gap-1 font-semibold">
          Unit
          <select className={`${fieldClass} w-full min-w-0`} onChange={(event) => onChange({ unit: event.target.value })} value={item.unit}>
            <option value={gramsUnit}>grams</option>
            {item.food.measures.map((measure) => <option key={measure.label} value={measure.label}>{measure.label} ({measure.grams} g)</option>)}
          </select>
        </label>
      </div>
      {grams.ok ? (
        <p className="mt-3 side-note">
          {item.unit !== gramsUnit && <span className="font-semibold">{grams.data} g · </span>}
          {describeItemNutrition(itemNutrition(item.food.nutrition, grams.data))}
        </p>
      ) : (
        item.amount !== "" && <p className="mt-3 text-danger" role="alert">{grams.error}</p>
      )}
    </li>
  );
}

type MealBuilderProps = {
  foods: BuilderFood[];
  initial: MealBuilderInitial;
  // Foods from the user's latest saved meals, newest first, shown as quick picks.
  recentFoodIds: string[];
  // The amount each food was last saved with, filled in when it is added.
  lastGrams: Record<string, number>;
  suggestionContext: SuggestionContext;
};

const subscribeNever = () => () => {};

// The server cannot see the browser's saved draft, so the form renders without it first and starts
// again from the draft (if any) once it is running in the browser. The workout log does the same.
export function MealBuilder(props: MealBuilderProps) {
  const inBrowser = useSyncExternalStore(subscribeNever, () => true, () => false);
  return <MealForm key={inBrowser ? "browser" : "server"} {...props} inBrowser={inBrowser} />;
}

function MealForm({ foods: loadedFoods, initial, recentFoodIds, lastGrams, suggestionContext, inBrowser }: MealBuilderProps & { inBrowser: boolean }) {
  const router = useRouter();
  const today = localToday();
  // Own foods added while this form is open, until the page's own list has them too.
  const [addedFoods, setAddedFoods] = useState<BuilderFood[]>([]);
  // The search text while the "add your own food" form is open, otherwise null.
  const [ownFoodText, setOwnFoodText] = useState<string | null>(null);
  const foodsById = new Map([...addedFoods, ...loadedFoods].map((food) => [food.id, food]));
  // A deleted own food stays in the meals that have it, but is not offered again.
  const foods = [...foodsById.values()].filter((food) => !food.deleted);
  const draftKey = mealDraftKey(initial.mealId);
  // What the form shows with no draft: the saved meal when editing, otherwise an empty one.
  const [baseline] = useState<MealDraft>(() => mealBaseline(initial, today, foodsById));
  const [restored, setRestored] = useState(() => (inBrowser ? readDraft(draftKey, foodsById) : null));
  const start = restored ?? baseline;
  const nextKey = useRef(start.items.length);
  const [date, setDate] = useState(start.date);
  // null until the user picks a meal (or saves), so the default is the next free one.
  const [labelChoice, setLabelChoice] = useState(start.label);
  // "I ate this": null until the user (or a saved meal) sets it, so the default follows the date.
  const [eatenChoice, setEatenChoice] = useState(start.eaten);
  const [items, setItems] = useState<MealFormItem[]>(() => draftItems(start, foodsById));
  const [showDetails, setShowDetails] = useState(false);
  const [search, setSearch] = useState("");
  const [focusKey, setFocusKey] = useState<number>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  // Keep the draft in step with the form. A form with no foods, or one that matches its starting point, keeps none.
  useEffect(() => {
    if (!inBrowser) return;
    const current = toDraft(date, labelChoice, eatenChoice, items);
    try {
      if (items.length === 0 || sameDraft(current, baseline)) clearMealDraft(window.localStorage, draftKey);
      else writeMealDraft(window.localStorage, draftKey, current);
    } catch {
      // Storage can be blocked or full; the form still works without a draft.
    }
  }, [inBrowser, date, labelChoice, eatenChoice, items, baseline, draftKey]);

  function discardDraft() {
    setDate(baseline.date);
    setLabelChoice(baseline.label);
    setEatenChoice(baseline.eaten);
    setItems(draftItems(baseline, foodsById));
    nextKey.current = baseline.items.length;
    setFocusKey(undefined);
    setError(undefined);
    setRestored(null);
  }

  const checked = items.map((item) => ({ item, grams: formItemGrams(item) }));
  const usable = checked.flatMap(({ item, grams }) => (grams.ok ? [{ food: item.food.nutrition, grams: grams.data }] : []));
  const totals = mealTotals(usable);
  const hasUnusableItem = checked.some(({ grams }) => !grams.ok);
  // Foods already in this meal are not offered again as quick picks or suggestions.
  const inMeal = new Set(items.map((item) => item.food.id));
  const recentFoods = recentFoodIds.flatMap((id) => {
    const food = foodsById.get(id);
    return food && !food.deleted && !inMeal.has(id) ? [food] : [];
  });

  // Saved meals on the chosen date (not counting this one), fetched again when the date changes.
  const validDate = isCalendarDate(date);
  const target = suggestionContext.status === "ready" ? suggestionContext.target : null;
  const futureDate = validDate && date > today;
  const eaten = mealFormEaten(eatenChoice, date, today);
  const [day, setDay] = useState<{ date: string; result: DayTotalsResult }>();
  useEffect(() => {
    if (!validDate) return;
    let cancelled = false;
    loadDayTotalsAction(date, initial.mealId)
      .then((result) => { if (!cancelled) setDay({ date, result }); })
      .catch(() => { if (!cancelled) setDay({ date, result: { ok: false } }); });
    return () => { cancelled = true; };
  }, [validDate, date, initial.mealId]);

  const dayResult = day?.date === date ? day.result : undefined;
  const taken = dayResult?.ok ? takenMealLabels(dayResult.usedLabels) : [];
  const label = labelChoice ?? (dayResult?.ok ? firstFreeMealLabel(dayResult.usedLabels) : null);
  // An older meal keeps its free-text label as an extra option.
  const labelOptions = (mealLabels as readonly string[]).includes(initial.label) || initial.label === ""
    ? [...mealLabels]
    : [initial.label, ...mealLabels];

  let suggestionsView: SuggestionsView;
  if (suggestionContext.status === "error") suggestionsView = { state: "error" };
  else if (!target) suggestionsView = { state: "no-target" };
  else if (!validDate) suggestionsView = { state: "no-date" };
  else if (!dayResult) suggestionsView = { state: "loading" };
  else if (!dayResult.ok) suggestionsView = { state: "error" };
  else {
    // Every saved meal on the date, eaten or still planned, plus the foods currently in this unsaved meal.
    const remaining = remainingTargets(target, addTotals(addTotals(dayResult.totals, dayResult.planned), totals));
    suggestionsView = {
      state: "ready",
      afterPlanned: dayResult.planned.kcal > 0,
      remaining,
      suggestions: suggestFoodsByRole(foods.filter((food) => !inMeal.has(food.id)), remaining, {
        allergyTags: suggestionContext.allergyTags,
        avoidedFoodIds: suggestionContext.avoidedFoodIds,
      }),
    };
  }

  function addFood(food: BuilderFood) {
    const item = newFormItem(nextKey.current++, food, lastGrams);
    setItems((current) => [...current, item]);
    setFocusKey(item.key);
    setSearch("");
    setError(undefined);
  }

  function fail(text: string, openDetails = false) {
    setSaving(false);
    setError(text);
    if (openDetails) setShowDetails(true);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    if (hasUnusableItem) return fail("Enter a valid amount for each food, or remove it.");
    if (!validDate) return fail("Choose a valid date.", true);
    setSaving(true);
    let saveLabel = label;
    if (!saveLabel) {
      // Save was pressed before the day's meals loaded, or that read failed. Ask once more.
      const now = await loadDayTotalsAction(date, initial.mealId).catch(notSent);
      if (!now.ok) return fail("error" in now ? now.error : "Your meals for that day could not be loaded. Please try again.");
      saveLabel = firstFreeMealLabel(now.usedLabels);
      if (!saveLabel) return fail("All six meals are used on that day. Choose another date, or edit one of them on the Food page.", true);
    }
    // The meal is fixed from here and kept in the draft, so pressing Save again after a lost reply sends
    // the same meal. The server then sees that it is already saved.
    setLabelChoice(saveLabel);
    const result = await saveMealAction({
      mealId: initial.mealId,
      date,
      label: saveLabel,
      eaten,
      items: checked.flatMap(({ item, grams }) => (grams.ok ? [{ foodId: item.food.id, grams: grams.data }] : [])),
    }).catch(notSent);
    if (!result.ok) return fail(result.error, result.error.includes("Choose another label"));
    try {
      clearMealDraft(window.localStorage, draftKey);
    } catch {
      // Nothing to clear when storage is blocked.
    }
    const query = new URLSearchParams({ saved: result.warning ? "meal-unticked" : "meal" });
    const view = savedMealView(date, today);
    if (view !== "today") query.set("view", view);
    router.push(`/meals?${query}`);
  }

  // In place of the meal, which keeps its state and comes back with the food in it.
  if (ownFoodText !== null) {
    return (
      <section className="mt-6 grid gap-4">
        <h2 className="section-title">Add your own food</h2>
        <OwnFoodForm
          food={null}
          onCancel={() => setOwnFoodText(null)}
          onSaved={(food) => {
            setAddedFoods((current) => [...current, food]);
            addFood(food);
            setOwnFoodText(null);
          }}
          searchText={ownFoodText}
        />
      </section>
    );
  }

  return (
    <form className="mt-6 grid gap-6 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-6" onSubmit={submit}>
      <div className="grid min-w-0 gap-6 lg:col-start-1 lg:row-start-1">
        {restored && (
          <div className="alert-warn flex flex-wrap items-center justify-between gap-3" role="status">
            <span>Restored your unsaved meal.</span>
            <button className="btn-secondary btn-sm" onClick={discardDraft} type="button">Discard draft</button>
          </div>
        )}

        <section className="card !py-2">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 font-semibold" suppressHydrationWarning>{mealLine({ label, date, today, eaten })}</p>
            <button
              aria-expanded={showDetails}
              aria-label={showDetails ? "Close meal details" : "Change meal details"}
              className="btn-ghost btn-sm -mr-3 shrink-0"
              onClick={() => setShowDetails((shown) => !shown)}
              type="button"
            >
              {showDetails ? "Close" : "Change"}
            </button>
          </div>
          {showDetails && (
            <div className="grid gap-4 py-2 sm:grid-cols-2">
              <label className="grid min-w-0 gap-1 font-semibold">
                Meal
                <select className={fieldClass} onChange={(event) => { setLabelChoice(event.target.value); setError(undefined); }} value={label ?? ""}>
                  {!label && <option disabled value="">Choose a meal</option>}
                  {labelOptions.map((option) => {
                    const isTaken = taken.includes(option);
                    return <option disabled={isTaken} key={option} value={option}>{isTaken ? `${option} (taken)` : option}</option>;
                  })}
                </select>
              </label>
              <label className="grid min-w-0 gap-1 font-semibold">
                Date
                <input className={fieldClass} onChange={(event) => { setDate(event.target.value); setError(undefined); }} type="date" value={date} />
              </label>
              <div className="sm:col-span-2">
                <label className="flex min-h-11 w-fit items-center gap-2 font-semibold">
                  <input
                    checked={eaten}
                    className="h-5 w-5 accent-accent"
                    disabled={futureDate}
                    onChange={(event) => setEatenChoice(event.target.checked)}
                    type="checkbox"
                  />
                  I ate this
                </label>
                <p className="side-note">
                  {futureDate ? "A future meal is saved as planned. Tick it on the Food page once you eat it." : "Only meals ticked as eaten count toward the day's totals."}
                </p>
              </div>
            </div>
          )}
        </section>

        <section className="grid gap-4">
          <div>
            <FoodAutocomplete
              foods={foods}
              label="Add a food"
              onAddOwn={() => setOwnFoodText(search)}
              onSelect={(food) => {
                const found = foodsById.get(food.id);
                if (found) addFood(found);
              }}
              onValueChange={setSearch}
              placeholder="Start typing a food name"
              value={search}
            />
            <button className="btn-ghost btn-sm -ml-3 mt-1" onClick={() => setOwnFoodText(search)} type="button">Not in the list? Add your own food</button>
          </div>
          {recentFoods.length > 0 && (
            <div>
              <h2 className="font-semibold">Recent foods</h2>
              <ul className="mt-2 grid grid-cols-2 gap-2">
                {recentFoods.map((food) => (
                  <li key={food.id}>
                    <button aria-label={`Add ${food.name}, ${lastGrams[food.id]} g`} className="choice flex h-full w-full items-center gap-2 !py-2" onClick={() => addFood(food)} type="button">
                      <span className="min-w-0 flex-1 break-words">
                        <span className="block font-semibold">{food.name}</span>
                        <span className="block side-note">{lastGrams[food.id]} g</span>
                      </span>
                      <Icon className="size-4 shrink-0 text-accent-text" name="add" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {items.length > 0 && (
          <section>
            <h2 className="section-title">In this meal</h2>
            <ul className="mt-3 grid gap-3">
              {items.map((item) => (
                <ItemCard
                  focus={item.key === focusKey}
                  item={item}
                  key={item.key}
                  onChange={(changes) => setItems((current) => current.map((existing) => (existing.key === item.key ? { ...existing, ...changes } : existing)))}
                  onRemove={() => setItems((current) => current.filter((existing) => existing.key !== item.key))}
                />
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* 80 px from the top, so it clears the sticky header (57 px). */}
      <aside className="grid gap-6 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100vh-6.5rem)] lg:overflow-y-auto">
        {/* Totals of nothing say nothing, so they wait for the first food. */}
        {items.length > 0 && (
          <section className="card">
            <h2 className="section-title">Meal totals</h2>
            {/* Calories and protein first, carbs and fat second. */}
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
              <div><dt className="side-note">Calories</dt><dd className="text-2xl font-medium tabular-nums">{formatKcal(totals.kcal)}</dd></div>
              <div><dt className="side-note">Protein</dt><dd className="text-2xl font-medium tabular-nums">{formatGrams(totals.protein_g)}</dd></div>
              <div><dt className="side-note">Carbs</dt><dd className="font-semibold tabular-nums">{formatGrams(totals.carbs_g)}</dd></div>
              <div><dt className="side-note">Fat</dt><dd className="font-semibold tabular-nums">{formatGrams(totals.fat_g)}</dd></div>
            </dl>
            {hasUnusableItem && <p className="mt-3 text-muted">Foods with an unfinished amount are left out of these totals.</p>}
          </section>
        )}

        <SuggestionsPanel date={date} onAdd={addFood} view={suggestionsView} />
      </aside>

      {/* Under 1024px the Save bar sticks to the bottom of the screen, edge to edge, so it is never buried under totals and suggestions. */}
      <div className="sticky bottom-[var(--tab-bar-space)] z-10 -mx-4 md:bottom-0 grid gap-3 border-t border-line bg-page px-4 py-3 sm:-mx-5 sm:px-5 lg:static lg:col-start-1 lg:row-start-2 lg:mx-0 lg:self-start lg:border-0 lg:bg-transparent lg:p-0">
        {error && <p className="alert-danger" role="alert">{error}</p>}
        <button className="btn-primary w-full lg:w-fit" disabled={saving || items.length === 0} type="submit">
          {saving ? "Saving…" : "Save meal"}
        </button>
      </div>
    </form>
  );
}
