import { useState } from "react";
import { formatFiber } from "@/lib/food-catalog";
import { describeNutrition, itemNutrition } from "@/lib/meal";
import type { BuilderFood } from "@/lib/meal-foods";
import { checkOwnFood, emptyOwnFood, maxFoodNameLength, ownFoodAllergyNote, ownFoodEditNote, ownFoodFields, ownFoodHint, type OwnFoodField, type OwnFoodFields } from "@/lib/own-food";
import { Screen } from "~/components/screen";
import { Alert, Button, Card, Field, NumberField, Row, Stack, Txt } from "~/components/ui";
import { confirmAction, useAction } from "~/lib/actions";
import { deleteOwnFood, saveOwnFood } from "~/services/foods";

// Add or change a user's own food (web: src/components/own-food-form.tsx). It fills the screen: on its own route, or
// in place of the meal form, which keeps its state. food is null for a new one, and searchText is then what was typed.
export function OwnFoodForm({ food, searchText, title, onSaved, onCancel, onDeleted }: {
  food: BuilderFood | null;
  searchText?: string;
  title?: string;
  onSaved: (food: BuilderFood) => void;
  onCancel: () => void;
  onDeleted?: () => void;
}) {
  const [fields, setFields] = useState<OwnFoodFields>(() => (food ? ownFoodFields(food) : emptyOwnFood(searchText)));
  const [tried, setTried] = useState(false);
  const save = useAction(saveOwnFood, "Your food could not be saved. Please try again.", (result) => {
    if (result.ok) onSaved(result.food);
  });
  const remove = useAction(deleteOwnFood, "The food could not be deleted. Please try again.", onDeleted);
  const checked = checkOwnFood(fields);
  const errors = tried && !checked.ok ? checked.problems : {};
  const hint = ownFoodHint(fields);

  const set = (field: OwnFoodField) => (value: string) => {
    setFields((current) => ({ ...current, [field]: value }));
    save.setError(undefined);
  };

  async function submit() {
    setTried(true);
    if (checked.ok) await save.run(food?.id ?? null, fields);
  }

  async function removeFood() {
    if (food && (await confirmAction({ title: "Delete this food?", message: "Meals that have it keep it.", confirmLabel: "Yes, delete" }))) await remove.run(food.id);
  }

  const error = save.error ?? remove.error ?? (tried && !checked.ok ? checked.error : undefined);
  const footer = (
    <Stack gap={12}>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Row gap={12}>
        <Button onPress={onCancel} style={{ flex: 1 }} variant="secondary">Cancel</Button>
        <Button loading={save.pending} loadingText="Saving…" onPress={submit} style={{ flex: 2 }}>Save food</Button>
      </Row>
    </Stack>
  );

  return (
    <Screen footer={footer}>
      {title ? <Txt variant="section">{title}</Txt> : null}
      <Card>
        <Stack gap={16}>
          <Field autoCapitalize="sentences" error={errors.name} label="Name" maxLength={maxFoodNameLength} onChangeText={set("name")} value={fields.name} />
          <NumberField error={errors.grams} hint="From the label: for example 100, or the grams in one serving." label="Grams these numbers are for" onChangeText={set("grams")} value={fields.grams} />
          <Row align="flex-start" gap={12}>
            <NumberField error={errors.kcal} label="Calories (kcal)" onChangeText={set("kcal")} style={{ flex: 1 }} value={fields.kcal} />
            <NumberField error={errors.protein} label="Protein (g)" onChangeText={set("protein")} style={{ flex: 1 }} value={fields.protein} />
          </Row>
          <Row align="flex-start" gap={12}>
            <NumberField error={errors.carbs} label="Carbs (g)" onChangeText={set("carbs")} style={{ flex: 1 }} value={fields.carbs} />
            <NumberField error={errors.fat} label="Fat (g)" onChangeText={set("fat")} style={{ flex: 1 }} value={fields.fat} />
          </Row>
          <NumberField error={errors.fiber} hint="Leave it blank if you do not know." label="Fiber (g, optional)" onChangeText={set("fiber")} value={fields.fiber} />
          {checked.ok && Number(fields.grams) !== 100 ? (
            <Txt tone="muted" variant="small">Per 100 g: {describeNutrition(itemNutrition(checked.data, 100))} · Fiber {formatFiber(checked.data.fiber_g_per_100g).toLowerCase()}</Txt>
          ) : null}
          {hint ? <Alert tone="warn">{hint}</Alert> : null}
          <Txt tone="muted" variant="small">{ownFoodAllergyNote}</Txt>
          {food ? <Txt tone="muted" variant="small">{ownFoodEditNote}</Txt> : null}
        </Stack>
      </Card>
      {food ? <Button icon="trash" loading={remove.pending} loadingText="Deleting…" onPress={removeFood} variant="ghost">Delete food</Button> : null}
    </Screen>
  );
}
