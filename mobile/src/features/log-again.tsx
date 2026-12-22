import { useState } from "react";
import { Pressable, View } from "react-native";
import { formatKcal } from "@/lib/remaining-format";
import type { UsualMeal } from "@/lib/usual-meals";
import { Icon } from "~/components/icon";
import { Stack, Txt } from "~/components/ui";
import { useAction } from "~/lib/actions";
import { clockNow } from "~/lib/clock";
import { copyMealToDate } from "~/services/meals";
import { useTheme } from "~/theme/theme";

// "Log again" on Today (web: src/components/log-again.tsx): one tap saves a usual meal for today, ticked as eaten,
// with the amounts of the last time. Every screen then reloads, so the meal moves up into the list.
export function LogAgain({ meals }: { meals: UsualMeal[] }) {
  const { colors } = useTheme();
  const [savingId, setSavingId] = useState<string>();
  const [message, setMessage] = useState<string>();
  const copy = useAction(copyMealToDate, "That meal could not be logged. Please try again.", (result) => {
    if (result.ok) setMessage(result.warning ?? `Logged as ${result.label}.`);
  });

  async function log(meal: UsualMeal) {
    setSavingId(meal.mealId);
    setMessage(undefined);
    await copy.run(meal.mealId, clockNow().today, true);
    setSavingId(undefined);
  }

  if (meals.length === 0 && !message && !copy.error) return null;
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, marginTop: 4 }}>
      {meals.length > 0 ? <Txt accessibilityRole="header" tone="muted" variant="small">Log again</Txt> : null}
      {meals.map((meal) => (
        <Pressable
          accessibilityLabel={`Log ${meal.name} again, ${formatKcal(meal.kcal)}`}
          accessibilityRole="button"
          accessibilityState={{ disabled: savingId !== undefined, busy: savingId === meal.mealId }}
          disabled={savingId !== undefined}
          key={meal.mealId}
          onPress={() => void log(meal)}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, opacity: savingId !== undefined || pressed ? 0.6 : 1 })}
        >
          <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: colors.btn2Edge, alignItems: "center", justifyContent: "center" }}>
            <Icon color={colors.accentText} name="plus" size={14} />
          </View>
          <Stack gap={0} style={{ flex: 1 }}>
            <Txt weight="semibold">{meal.name}</Txt>
            <Txt tone="muted" variant="small">{savingId === meal.mealId ? "Logging…" : formatKcal(meal.kcal)}</Txt>
          </Stack>
        </Pressable>
      ))}
      {message ? <View accessibilityLiveRegion="polite"><Txt tone="muted" variant="small">{message}</Txt></View> : null}
      {copy.error ? <Txt accessibilityRole="alert" tone="danger">{copy.error}</Txt> : null}
    </View>
  );
}
