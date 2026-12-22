import { Pressable, View } from "react-native";
import { foodKind, nearestFoods, suggestFoods, type FoodRole, type PreparationState } from "@/lib/food-catalog";
import { useTheme } from "~/theme/theme";
import { Button, Field, Txt } from "./ui";

export type PickableFood = { id: string; name: string; role: FoodRole; preparation_state: PreparationState; own?: boolean };

// A food search with its matches listed right under the field (web: FoodAutocomplete). On a phone a
// floating dropdown hides behind the keyboard, so matches sit in the page and scroll with it.
export function FoodPicker<T extends PickableFood>({
  foods,
  value,
  onValueChange,
  onSelect,
  onAddOwn,
  label,
  placeholder,
}: {
  foods: T[];
  value: string;
  onValueChange: (value: string) => void;
  onSelect: (food: T) => void;
  /** Offers the typed text as a food of the user's own, under the matches. */
  onAddOwn?: () => void;
  label: string;
  placeholder?: string;
}) {
  const { colors } = useTheme();
  const typed = value.trim() !== "";
  const exact = typed ? suggestFoods(foods, value) : [];
  const nearest = typed && exact.length === 0 ? nearestFoods(foods, value) : [];
  const matches = nearest.length > 0 ? nearest : exact;

  return (
    <View style={{ gap: 8 }}>
      <Field autoCapitalize="none" label={label} maxLength={60} onChangeText={onValueChange} placeholder={placeholder} returnKeyType="search" value={value} />
      {typed && matches.length === 0 ? (
        <Txt tone="muted">{`No foods match “${value.trim()}”.`}</Txt>
      ) : null}
      {matches.length > 0 ? (
        <View accessibilityLabel={`${label} matches`} style={{ borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.field, overflow: "hidden" }}>
          {nearest.length > 0 ? <Txt style={{ paddingHorizontal: 12, paddingVertical: 8 }} tone="muted" variant="small">Closest foods</Txt> : null}
          {matches.map((food, index) => (
            <Pressable
              accessibilityHint="Adds this food"
              accessibilityRole="button"
              key={food.id}
              onPress={() => onSelect(food)}
              style={({ pressed }) => ({ paddingHorizontal: 12, paddingVertical: 12, minHeight: 48, borderTopWidth: index === 0 && nearest.length === 0 ? 0 : 1, borderTopColor: colors.line, backgroundColor: pressed ? colors.selected : "transparent" })}
            >
              <Txt weight="semibold">{food.name}</Txt>
              <Txt tone="muted" variant="small">{foodKind(food)}</Txt>
            </Pressable>
          ))}
        </View>
      ) : null}
      {onAddOwn ? (
        <Button icon="plus" onPress={onAddOwn} size="sm" style={{ alignSelf: "flex-start", marginLeft: -12 }} variant="ghost">{typed ? `Add “${value.trim()}” as your own food` : "Not in the list? Add your own food"}</Button>
      ) : null}
    </View>
  );
}
