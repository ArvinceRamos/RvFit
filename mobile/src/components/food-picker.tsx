import { Pressable, View } from "react-native";
import { nearestFoods, roleLabels, stateLabels, suggestFoods, type FoodRole, type PreparationState } from "@/lib/food-catalog";
import { useTheme } from "~/theme/theme";
import { Field, Txt } from "./ui";

export type PickableFood = { id: string; name: string; role: FoodRole; preparation_state: PreparationState };

// A food search with its matches listed right under the field (web: FoodAutocomplete). On a phone a
// floating dropdown hides behind the keyboard, so matches sit in the page and scroll with it.
export function FoodPicker<T extends PickableFood>({
  foods,
  value,
  onValueChange,
  onSelect,
  label,
  placeholder,
}: {
  foods: T[];
  value: string;
  onValueChange: (value: string) => void;
  onSelect: (food: T) => void;
  label: string;
  placeholder?: string;
}) {
  const { colors } = useTheme();
  const typed = value.trim() !== "";
  const exact = typed ? suggestFoods(foods, value) : [];
  const nearest = typed && exact.length === 0 ? nearestFoods(foods, value) : [];
  const matches = nearest.length > 0 ? nearest : exact;

  return (
    <View style={{ gap: 6 }}>
      <Field autoCapitalize="none" label={label} maxLength={60} onChangeText={onValueChange} placeholder={placeholder} returnKeyType="search" value={value} />
      {typed && matches.length === 0 ? (
        <Txt tone="muted" variant="small">{`No foods match “${value.trim()}”. Try a shorter word, or add its main ingredients.`}</Txt>
      ) : null}
      {matches.length > 0 ? (
        <View accessibilityLabel={`${label} matches`} style={{ borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.field, overflow: "hidden" }}>
          {nearest.length > 0 ? <Txt style={{ paddingHorizontal: 12, paddingVertical: 8 }} tone="muted" variant="xs">Closest foods</Txt> : null}
          {matches.map((food, index) => (
            <Pressable
              accessibilityHint="Adds this food"
              accessibilityRole="button"
              key={food.id}
              onPress={() => onSelect(food)}
              style={({ pressed }) => ({ paddingHorizontal: 12, paddingVertical: 10, minHeight: 48, borderTopWidth: index === 0 && nearest.length === 0 ? 0 : 1, borderTopColor: colors.line, backgroundColor: pressed ? colors.selected : "transparent" })}
            >
              <Txt weight="semibold">{food.name}</Txt>
              <Txt tone="muted" variant="xs">{roleLabels[food.role]} · {stateLabels[food.preparation_state]}</Txt>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
