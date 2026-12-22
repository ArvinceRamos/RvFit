import { useState } from "react";
import { Pressable, View } from "react-native";
import { foodRoles, roleLabels, stateLabels, type FoodRole, type PreparationState } from "@/lib/food-catalog";
import {
  allergenNotice,
  dietTagLabels,
  foodSettingsData,
  type DietTag,
  type FoodSettingsValues,
} from "@/lib/preferences";
import { Icon } from "~/components/icon";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { Alert, Button, Card, Checkbox, Stack, Txt } from "~/components/ui";
import { useAction } from "~/lib/actions";
import { keys } from "~/lib/query";
import { supabase } from "~/lib/supabase";
import { useScreenData } from "~/lib/use-screen-data";
import { saveFoodSettings } from "~/services/profile";
import { useTheme } from "~/theme/theme";

type AvoidableFood = { id: string; name: string; role: FoodRole; preparation_state: PreparationState; diet_tags: string[] };
const savedMessage = "Food settings saved.";

async function load() {
  // Own foods are left out: they are never suggested, so there is nothing to avoid.
  const [catalog, saved, avoided] = await Promise.all([
    supabase.from("foods").select("id, name, role, preparation_state, diet_tags").is("owner_id", null).order("name"),
    supabase.from("user_preferences").select("allergy_tags").maybeSingle(),
    supabase.from("user_avoided_foods").select("food_id"),
  ]);
  const data = foodSettingsData(catalog, saved, avoided);
  // No form after a failed read, so Save cannot overwrite real allergy data with blanks.
  if (!data) return { ok: false as const, error: "Your food settings could not be loaded. Nothing was changed. Please try again." };
  return { ok: true as const, ...data };
}

// Food settings (web: /meals/settings): allergies and foods to avoid.
export default function FoodSettings() {
  // Read again on each visit. The form starts from the first data it gets, so a cached copy could put
  // back allergies that were changed on the website since.
  const [visit] = useState(() => Date.now());
  const screen = useScreenData([...keys.preferences, "food", visit], load);
  if (screen.loading) return <LoadingView label="Loading food settings…" />;
  if (!screen.data) return <ErrorView message={screen.error ?? "Your food settings could not be loaded."} offline={screen.offline} onRetry={screen.retry} />;
  return <FoodSettingsForm foods={screen.data.foods as AvoidableFood[]} initial={screen.data.initial} offeredTags={screen.data.offeredTags} />;
}

function toggle<T extends string>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((existing) => existing !== item) : [...list, item];
}

function FoodSettingsForm({ initial, offeredTags, foods }: { initial: FoodSettingsValues; offeredTags: DietTag[]; foods: AvoidableFood[] }) {
  const { colors } = useTheme();
  const [values, setValues] = useState<FoodSettingsValues>(initial);
  const [message, setMessage] = useState<string>();
  const [openRole, setOpenRole] = useState<FoodRole | null>(null);
  const save = useAction(saveFoodSettings, "Your food settings could not be saved. Please try again.");

  function update(changes: Partial<FoodSettingsValues>) {
    setValues((current) => ({ ...current, ...changes }));
    setMessage(undefined);
  }

  async function submit() {
    setMessage(undefined);
    const result = await save.run(values);
    setMessage(result.ok ? savedMessage : result.error);
  }

  const footer = (
    <Stack gap={8}>
      {message ? <Alert tone={message === savedMessage ? "success" : "danger"}>{message}</Alert> : null}
      <Button full loading={save.pending} loadingText="Saving…" onPress={submit}>Save food settings</Button>
    </Stack>
  );

  return (
    <Screen footer={footer}>
      <Card>
        <Stack gap={12}>
          <Txt variant="section">Allergies</Txt>
          <Txt tone="muted">{allergenNotice}</Txt>
          {offeredTags.length === 0 ? (
            <Txt tone="muted">No allergy options are available yet.</Txt>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {offeredTags.map((tag) => (
                <View key={tag} style={{ flexBasis: "47%", flexGrow: 1 }}>
                  <Checkbox checked={values.allergyTags.includes(tag)} label={dietTagLabels[tag]} onChange={() => update({ allergyTags: toggle(values.allergyTags, tag) })} />
                </View>
              ))}
            </View>
          )}
        </Stack>
      </Card>

      <Card>
        <Stack gap={12}>
          <Txt variant="section">Foods to avoid</Txt>
          <Txt tone="muted">These foods will not be suggested. This is separate from allergies.</Txt>
          {foodRoles.map((role) => {
            const roleFoods = foods.filter((food) => food.role === role);
            if (roleFoods.length === 0) return null;
            const selectedCount = roleFoods.filter((food) => values.avoidedFoodIds.includes(food.id)).length;
            const open = openRole === role;
            return (
              <View key={role} style={{ borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.tile }}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpenRole(open ? null : role)} style={{ flexDirection: "row", alignItems: "center", padding: 12, minHeight: 44 }}>
                  <Txt style={{ flex: 1 }} variant="label">{roleLabels[role]} ({selectedCount} selected)</Txt>
                  <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}><Icon color={colors.muted} name="chevron-down" /></View>
                </Pressable>
                {open ? (
                  <View style={{ borderTopWidth: 1, borderTopColor: colors.line, padding: 8, gap: 8 }}>
                    {roleFoods.map((food) => (
                      <Checkbox
                        checked={values.avoidedFoodIds.includes(food.id)}
                        key={food.id}
                        label={`${food.name} (${stateLabels[food.preparation_state]})`}
                        onChange={() => update({ avoidedFoodIds: toggle(values.avoidedFoodIds, food.id) })}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </Stack>
      </Card>
    </Screen>
  );
}
