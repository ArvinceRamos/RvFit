import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { formatMeasures, stateLabels } from "@/lib/food-catalog";
import { addTotals, describeItemNutrition, describeNutrition, isCalendarDate, itemNutrition, mealFormEaten, mealTotals } from "@/lib/meal";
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
import { allergenNotice } from "@/lib/preferences";
import { describeRemaining, formatGrams, formatKcal } from "@/lib/remaining-format";
import { remainingTargets, suggestFoodsByRole, type SuggestionRole } from "@/lib/suggestions";
import { formatCalendarDate } from "@/lib/workouts/format";
import { DateStepper } from "~/components/date-stepper";
import { FoodPicker } from "~/components/food-picker";
import { Screen } from "~/components/screen";
import { Alert, Button, Card, Checkbox, Chip, Field, Row, Stack, TextLink, Tile, Txt } from "~/components/ui";
import { clockNow } from "~/lib/clock";
import { refreshAll } from "~/lib/query";
import { fetchDayTotals, saveMeal } from "~/services/meals";
import { useTheme } from "~/theme/theme";

// The Add food form (web: src/components/meal-builder.tsx): one food search, recent foods with their last
// amount, the meal's details in one line, live totals, and what is left for the day with suggested foods.
// An unsaved meal is kept on the phone as a draft.

export type MealBuilderInitial = { mealId: string | null; date: string; label: string; eaten: boolean | null; items: { foodId: string; grams: number }[] };

const sendError = "Your meal could not be saved. Please try again.";

function storage(): Storage {
  return globalThis.localStorage as Storage;
}

function readDraft(key: string, foodsById: Map<string, BuilderFood>): MealDraft | null {
  try {
    return readMealDraft(storage(), key, foodsById);
  } catch {
    return null;
  }
}

// focus: a food just added with no amount yet, so the keyboard opens on its amount.
function ItemCard({ item, focus, onChange, onRemove }: { item: MealFormItem; focus: boolean; onChange: (changes: Partial<Pick<MealFormItem, "amount" | "unit">>) => void; onRemove: () => void }) {
  const { colors } = useTheme();
  const amount = useRef<TextInput>(null);
  useEffect(() => {
    if (focus) amount.current?.focus();
  }, [focus]);
  const grams = formItemGrams(item);
  return (
    <View style={{ borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, padding: 14, gap: 10 }}>
      <Row align="flex-start" style={{ justifyContent: "space-between" }}>
        <Txt style={{ flex: 1 }} weight="bold">
          {item.food.name} <Txt tone="muted" variant="small">({stateLabels[item.food.preparation_state]})</Txt>
        </Txt>
        <TextLink accessibilityLabel={`Remove ${item.food.name}`} onPress={onRemove} tone="muted">Remove</TextLink>
      </Row>
      <Field inputRef={amount} keyboardType="decimal-pad" label="Amount" onChangeText={(value) => onChange({ amount: value })} returnKeyType="done" value={item.amount} />
      <Stack gap={6}>
        <Txt variant="label">Unit</Txt>
        <Row gap={8} wrap>
          <Chip label="grams" onPress={() => onChange({ unit: gramsUnit })} selected={item.unit === gramsUnit} />
          {item.food.measures.map((measure) => (
            <Chip key={measure.label} label={`${measure.label} (${measure.grams} g)`} onPress={() => onChange({ unit: measure.label })} selected={item.unit === measure.label} />
          ))}
        </Row>
      </Stack>
      {grams.ok ? (
        <Txt tone="muted" variant="small">
          {item.unit !== gramsUnit ? <Txt variant="small" weight="semibold">{grams.data} g · </Txt> : null}
          {describeItemNutrition(itemNutrition(item.food.nutrition, grams.data))}
        </Txt>
      ) : item.amount !== "" ? (
        <Txt accessibilityRole="alert" tone="danger" variant="small">{grams.error}</Txt>
      ) : null}
    </View>
  );
}

const roleHeadings: Record<SuggestionRole, { title: string; macro: string }> = {
  protein: { title: "Protein foods", macro: "protein" },
  carb: { title: "Carb foods", macro: "carbs" },
  fat: { title: "Fat foods", macro: "fat" },
};

export function MealBuilder({ foods, initial, recentFoodIds, lastGrams, suggestionContext }: { foods: BuilderFood[]; initial: MealBuilderInitial; recentFoodIds: string[]; lastGrams: Record<string, number>; suggestionContext: SuggestionContext }) {
  const { colors } = useTheme();
  const today = clockNow().today;
  const foodsById = new Map(foods.map((food) => [food.id, food]));
  const draftKey = mealDraftKey(initial.mealId);
  const [baseline] = useState<MealDraft>(() => mealBaseline(initial, today, foodsById));
  const [restored, setRestored] = useState(() => readDraft(draftKey, foodsById));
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
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Keep the draft in step with the form. A form with no foods, or one that matches its starting point, keeps none.
  useEffect(() => {
    const current = toDraft(date, labelChoice, eatenChoice, items);
    try {
      if (items.length === 0 || sameDraft(current, baseline)) clearMealDraft(storage(), draftKey);
      else writeMealDraft(storage(), draftKey, current);
    } catch {
      // Storage can fail; the form still works without a draft.
    }
  }, [date, labelChoice, eatenChoice, items, baseline, draftKey]);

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
  const totals = mealTotals(checked.flatMap(({ item, grams }) => (grams.ok ? [{ food: item.food.nutrition, grams: grams.data }] : [])));
  const hasUnusableItem = checked.some(({ grams }) => !grams.ok);
  // Foods already in this meal are not offered again as quick picks or suggestions.
  const inMeal = new Set(items.map((item) => item.food.id));
  const recentFoods = recentFoodIds.flatMap((id) => {
    const food = foodsById.get(id);
    return food && !inMeal.has(id) ? [food] : [];
  });

  const validDate = isCalendarDate(date);
  const target = suggestionContext.status === "ready" ? suggestionContext.target : null;
  const futureDate = validDate && date > today;
  const eaten = mealFormEaten(eatenChoice, date, today);
  // Saved meals on the chosen date (not counting this one), loaded again when the date changes.
  const day = useQuery({ queryKey: ["meals", "day-totals", date, initial.mealId], queryFn: () => fetchDayTotals(date, initial.mealId), enabled: validDate });
  const dayResult = day.data;
  const taken = dayResult?.ok ? takenMealLabels(dayResult.usedLabels) : [];
  const label = labelChoice ?? (dayResult?.ok ? firstFreeMealLabel(dayResult.usedLabels) : null);
  // An older meal keeps its free-text label as an extra option.
  const labelOptions = (mealLabels as readonly string[]).includes(initial.label) || initial.label === "" ? [...mealLabels] : [initial.label, ...mealLabels];

  function addFood(food: BuilderFood) {
    const item = newFormItem(nextKey.current++, food, lastGrams);
    setItems((current) => [...current, item]);
    setFocusKey(item.amount === "" ? item.key : undefined);
    setSearch("");
    setError(undefined);
  }

  function fail(text: string, openDetails = false) {
    setSaving(false);
    setError(text);
    if (openDetails) setShowDetails(true);
  }

  async function submit() {
    setError(undefined);
    if (hasUnusableItem) return fail("Enter a valid amount for each food, or remove it.");
    setSaving(true);
    let saveLabel = label;
    if (!saveLabel) {
      // Save was pressed before the day's meals loaded, or that read failed. Ask once more.
      const now = await fetchDayTotals(date, initial.mealId).catch(() => ({ ok: false as const }));
      if (!now.ok) return fail("Your meals for that day could not be loaded. Please try again.");
      saveLabel = firstFreeMealLabel(now.usedLabels);
      if (!saveLabel) return fail("All six meals are used on that day. Choose another date, or edit one of them on the Food page.", true);
    }
    // The meal is fixed from here and kept in the draft, so pressing Save again after a lost reply sends
    // the same meal. The save then sees that it is already there.
    setLabelChoice(saveLabel);
    const result = await saveMeal({
      mealId: initial.mealId,
      date,
      label: saveLabel,
      eaten,
      items: checked.flatMap(({ item, grams }) => (grams.ok ? [{ foodId: item.food.id, grams: grams.data }] : [])),
    }).catch(() => ({ ok: false as const, error: sendError }));
    if (!result.ok) return fail(result.error, result.error.includes("Choose another label"));
    try {
      clearMealDraft(storage(), draftKey);
    } catch {}
    // Go back straight away; every screen reloads its data in the background.
    void refreshAll();
    const view = savedMealView(date, today);
    router.dismissTo({ pathname: "/food", params: { saved: result.warning ? "meal-unticked" : view === "today" ? "meal" : `meal-${view}` } });
  }

  let remainingView: React.ReactNode;
  if (suggestionContext.status === "error") remainingView = <Alert tone="danger">Suggestions are not available right now. Please try again.</Alert>;
  else if (!target) remainingView = <Txt tone="muted" variant="small">Suggestions need a saved calorie target. <TextLink onPress={() => router.push("/start")}>Set up a target</TextLink>, then save it to your account.</Txt>;
  else if (!dayResult) remainingView = <Txt tone="muted" variant="small">{"Loading the day's totals…"}</Txt>;
  else if (!dayResult.ok) remainingView = <Alert tone="danger">Suggestions are not available right now. Please try again.</Alert>;
  else {
    // Every saved meal on the date, eaten or still planned, plus the foods currently in this unsaved meal.
    const remaining = remainingTargets(target, addTotals(addTotals(dayResult.totals, dayResult.planned), totals));
    const suggestions = suggestFoodsByRole(foods.filter((food) => !inMeal.has(food.id)), remaining, { allergyTags: suggestionContext.allergyTags, avoidedFoodIds: suggestionContext.avoidedFoodIds });
    remainingView = (
      <Stack gap={12}>
        <Row align="flex-start" gap={10}>
          <Tile style={{ flex: 1, gap: 2 }}><Txt tone="muted" variant="small">Calories</Txt><Txt variant="h2">{describeRemaining(remaining.kcal, "kcal")}</Txt></Tile>
          <Tile style={{ flex: 1, gap: 2 }}><Txt tone="muted" variant="small">Protein</Txt><Txt variant="h2">{describeRemaining(remaining.protein_g, "g")}</Txt></Tile>
        </Row>
        <Txt tone="muted" variant="small">
          Carbs {describeRemaining(remaining.carbs_g, "g")} · Fat {describeRemaining(remaining.fat_g, "g")} · Fiber {remaining.fiber_g === null ? "Incomplete" : describeRemaining(remaining.fiber_g, "g")}
        </Txt>
        {remaining.fiber_g === null ? <Txt tone="muted" variant="small">Some foods have no fiber listed, so the remaining fiber is not shown.</Txt> : null}
        <Row style={{ justifyContent: "space-between", marginTop: 8 }} wrap>
          <Txt variant="section">Suggested foods</Txt>
          <Button onPress={() => setShowSuggestions((shown) => !shown)} size="sm" variant="secondary">{showSuggestions ? "Hide suggestions" : "Show suggestions"}</Button>
        </Row>
        {showSuggestions ? (
          <Stack gap={14}>
            <Txt tone="muted" variant="small">These are foods to consider, not amounts. Add one, then enter how much you eat.</Txt>
            {suggestions.map((group) => (
              <Stack gap={8} key={group.role}>
                <Txt weight="bold">{roleHeadings[group.role].title}</Txt>
                {group.status === "met" ? (
                  <Txt tone="muted" variant="small">{group.remaining_g === 0 ? `Your ${roleHeadings[group.role].macro} target is reached.` : `You are over your ${roleHeadings[group.role].macro} target, so none are suggested.`}</Txt>
                ) : null}
                {group.status === "none_available" ? <Txt tone="muted" variant="small">No matching suggestion is available.</Txt> : null}
                {group.status === "suggestions"
                  ? group.foods.map(({ food, macro_g_per_kcal }) => {
                      const measures = formatMeasures(food.measures);
                      return (
                        <Tile key={food.id} style={{ gap: 4 }}>
                          <Row align="flex-start" style={{ justifyContent: "space-between" }}>
                            <Txt style={{ flex: 1 }} weight="semibold">{food.name} <Txt tone="muted" variant="small">({stateLabels[food.preparation_state]})</Txt></Txt>
                            <Button accessibilityLabel={`Add ${food.name}`} onPress={() => addFood(food)} size="sm" variant="secondary">Add</Button>
                          </Row>
                          <Txt tone="muted" variant="small">{(macro_g_per_kcal * 100).toFixed(1)} g {roleHeadings[group.role].macro} per 100 kcal</Txt>
                          <Txt tone="muted" variant="small">Per 100 g: {describeNutrition(itemNutrition(food.nutrition, 100))}</Txt>
                          <Txt tone="muted" variant="small">{measures ? `Common measures: ${measures}` : "No common measures listed. Use grams."}</Txt>
                        </Tile>
                      );
                    })
                  : null}
              </Stack>
            ))}
            <Txt tone="muted" variant="small">
              Suggestions skip foods that match the allergies and avoided foods saved in your <TextLink onPress={() => router.push("/food-settings")}>food settings</TextLink>. {allergenNotice}
            </Txt>
          </Stack>
        ) : null}
      </Stack>
    );
  }

  const footer = (
    <Stack gap={10}>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Row gap={12}>
        <Stack gap={0} style={{ flex: 1 }}>
          <Txt variant="label">{formatKcal(totals.kcal)}</Txt>
          <Txt tone="muted" variant="xs">{formatGrams(totals.protein_g)} protein</Txt>
        </Stack>
        <Button disabled={items.length === 0} loading={saving} loadingText="Saving…" onPress={submit} style={{ flex: 2 }}>Save meal</Button>
      </Row>
    </Stack>
  );

  return (
    <Screen footer={footer}>
      {restored ? (
        <Alert tone="warn">
          <Row style={{ justifyContent: "space-between" }} wrap>
            <Txt tone="warn" variant="small">Restored your unsaved meal.</Txt>
            <Button onPress={discardDraft} size="sm" variant="secondary">Discard draft</Button>
          </Row>
        </Alert>
      ) : null}

      <View style={{ borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 14, paddingVertical: 6, gap: 12 }}>
        <Row style={{ justifyContent: "space-between" }}>
          <Txt style={{ flex: 1 }} weight="semibold">{mealLine({ label, date, today, eaten })}</Txt>
          <TextLink accessibilityLabel={showDetails ? "Close meal details" : "Change meal details"} onPress={() => setShowDetails((shown) => !shown)} tall>{showDetails ? "Close" : "Change"}</TextLink>
        </Row>
        {showDetails ? (
          <Stack gap={14} style={{ paddingBottom: 8 }}>
            <Stack gap={8}>
              <Txt variant="label">Meal</Txt>
              <Row gap={8} wrap>
                {labelOptions.map((option) => {
                  const isTaken = taken.includes(option);
                  return <Chip disabled={isTaken} key={option} label={isTaken ? `${option} (taken)` : option} onPress={() => { setLabelChoice(option); setError(undefined); }} selected={label === option} />;
                })}
              </Row>
            </Stack>
            <DateStepper label="Date" onChange={(next) => { setDate(next); setError(undefined); }} today={today} value={date} />
            {futureDate ? (
              <Txt tone="muted" variant="small">A future meal is saved as planned. Tick it on the Food page once you eat it.</Txt>
            ) : (
              <Stack gap={4}>
                <Checkbox checked={eaten} label="I ate this" onChange={setEatenChoice} />
                <Txt tone="muted" variant="xs">{"Only meals ticked as eaten count toward the day's totals."}</Txt>
              </Stack>
            )}
          </Stack>
        ) : null}
      </View>

      <FoodPicker foods={foods} label="Add a food" onSelect={addFood} onValueChange={setSearch} placeholder="Start typing a food name" value={search} />

      {recentFoods.length > 0 ? (
        <Stack gap={8}>
          <Txt variant="label">Recent foods</Txt>
          <Row gap={8} wrap>
            {recentFoods.map((food) => <Chip accessibilityHint={`Adds ${food.name}`} key={food.id} label={`+ ${food.name} · ${lastGrams[food.id]} g`} onPress={() => addFood(food)} />)}
          </Row>
        </Stack>
      ) : null}

      {items.length > 0 ? (
        <Stack gap={8}>
          <Txt variant="section">In this meal</Txt>
          {items.map((item) => (
            <ItemCard
              focus={item.key === focusKey}
              item={item}
              key={item.key}
              onChange={(changes) => setItems((current) => current.map((existing) => (existing.key === item.key ? { ...existing, ...changes } : existing)))}
              onRemove={() => setItems((current) => current.filter((existing) => existing.key !== item.key))}
            />
          ))}
        </Stack>
      ) : null}

      <Card>
        <Stack gap={10}>
          <Txt variant="section">Meal totals</Txt>
          <Row align="flex-start" gap={10}>
            <Stack gap={0} style={{ flex: 1 }}><Txt tone="muted" variant="small">Calories</Txt><Txt style={{ fontSize: 22 }} weight="bold">{formatKcal(totals.kcal)}</Txt></Stack>
            <Stack gap={0} style={{ flex: 1 }}><Txt tone="muted" variant="small">Protein</Txt><Txt style={{ fontSize: 22 }} weight="bold">{formatGrams(totals.protein_g)}</Txt></Stack>
          </Row>
          <Txt tone="muted" variant="small">Carbs {formatGrams(totals.carbs_g)} · Fat {formatGrams(totals.fat_g)} · Fiber {totals.fiber_g === null ? "Incomplete" : formatGrams(totals.fiber_g)}</Txt>
          {totals.fiber_incomplete ? <Txt tone="muted" variant="small">Some foods have no fiber listed, so the fiber total is not shown.</Txt> : null}
          {hasUnusableItem ? <Txt tone="muted" variant="small">Foods with an unfinished amount are left out of these totals.</Txt> : null}
          <Txt tone="muted" variant="small">Fiber is included in carbohydrates.</Txt>
        </Stack>
      </Card>

      <Card>
        <Stack gap={10}>
          <Txt variant="section">{dayResult?.ok && dayResult.planned.kcal > 0 ? "Left after planned meals" : "Left for the day"}</Txt>
          <Txt tone="muted" variant="small">Your target for {isCalendarDate(date) ? formatCalendarDate(date) : "this date"}, minus every meal saved for it (planned ones too) and the foods in this meal.</Txt>
          {remainingView}
        </Stack>
      </Card>
    </Screen>
  );
}
