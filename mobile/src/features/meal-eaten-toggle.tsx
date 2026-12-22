import * as Haptics from "expo-haptics";
import { useEffect, useState, type ReactNode } from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";
import { Row, Stack, TickBox, Txt } from "~/components/ui";
import { refreshAll } from "~/lib/query";
import { setMealEaten } from "~/services/meals";

// "I ate this" for a saved meal (web: MealEatenToggle). Future days cannot be ticked. The tick shows
// at once and is undone with a message if the save fails. The whole row is the tap target: the meal's name (children), then its
// label and detail. A tick is answered in the detail's place ("+32 g protein, 10 g to go"), so nothing on the screen moves.
// answer: what this meal did for the day as it stands now (tickText). badge sits after the detail.
export function MealEatenToggle({ mealId, label, eaten, future, answer, detail, badge, children }: { mealId: string; label: string; eaten: boolean; future: boolean; answer: string; detail: string; badge?: ReactNode; children: ReactNode }) {
  const [checked, setChecked] = useState(eaten);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  // A reload that brings a different saved tick (for example from another screen) replaces the shown one.
  const [savedEaten, setSavedEaten] = useState(eaten);
  if (eaten !== savedEaten) {
    setSavedEaten(eaten);
    setChecked(eaten);
  }

  // The answer is kept when the reload brings this meal in the day's totals, and goes away when the totals change again,
  // so an older row never shows an old "to go".
  const [ticked, setTicked] = useState(false);
  const [kept, setKept] = useState<string>();
  if (ticked && eaten) {
    setTicked(false);
    setKept(answer);
  } else if (kept !== undefined && eaten && kept !== answer) {
    setKept(undefined);
  }
  const shown = (eaten && checked && kept) || "";
  // The row's own label does not have the answer, so a screen reader hears it once, here.
  useEffect(() => {
    if (shown) AccessibilityInfo.announceForAccessibility(shown);
  }, [shown]);

  async function toggle() {
    const next = !checked;
    setBusy(true);
    setError(undefined);
    setChecked(next);
    setKept(undefined);
    void Haptics.selectionAsync().catch(() => {});
    const result = await setMealEaten(mealId, next).catch(() => ({ ok: false as const, error: "The meal could not be updated. Please try again." }));
    setBusy(false);
    if (!result.ok) {
      setChecked(!next);
      setError(result.error);
      return;
    }
    setTicked(next);
    await refreshAll();
  }

  return (
    <View style={{ gap: 4, flex: 1 }}>
      <Pressable
        accessibilityHint={future ? "You can tick this on the day." : undefined}
        accessibilityLabel={`Ate ${label}`}
        accessibilityRole="checkbox"
        accessibilityState={{ checked, disabled: busy || future }}
        disabled={busy || future}
        onPress={toggle}
        style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}
      >
        <TickBox checked={checked} dimmed={busy || future} pop={checked && (!eaten || !!shown)} />
        <Stack gap={0} style={{ flex: 1 }}>
          <Txt weight="semibold">{children}</Txt>
          <Row gap={8} wrap>
            <Txt tone="muted" variant="small">{label} · {shown ? <Txt tone="accent" variant="small" weight="semibold">{shown}</Txt> : detail}</Txt>
            {shown ? null : badge}
          </Row>
        </Stack>
      </Pressable>
      {error ? <Txt tone="danger">{error}</Txt> : null}
    </View>
  );
}
