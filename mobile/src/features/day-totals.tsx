import { router } from "expo-router";
import { View } from "react-native";
import type { MealTotals } from "@/lib/meal";
import { remainingTargets } from "@/lib/suggestions";
import type { DailyTargets } from "@/lib/suggestions";
import { describeRemaining, formatGrams, progressPercent } from "@/lib/remaining-format";
import { ProgressBar, Row, Stack, TextLink, Tile, Txt } from "~/components/ui";
import { useTheme } from "~/theme/theme";

const number = (value: number) => (Math.round(value) || 0).toLocaleString("en-US");

// Today's calories left, with the macros in one line (web: CaloriesLeft in src/components/today-summary.tsx).
export function CaloriesLeft({ target, totals, plannedKcal }: { target: DailyTargets | null; totals: MealTotals; plannedKcal: number }) {
  const { colors } = useTheme();
  if (!target) return <DayTotals target={null} totals={totals} />;
  const over = Math.round(target.kcal - totals.kcal) < 0;
  // "1,233 kcal left" with the number large and the words beside it. "Target reached" has no number.
  const remaining = describeRemaining(target.kcal - totals.kcal, "kcal");
  const [, value, words] = /^([\d,]+) (.+)$/.exec(remaining) ?? [];
  const macros = [
    { name: "Protein", eaten: totals.protein_g, goal: target.protein_g },
    { name: "Carbs", eaten: totals.carbs_g, goal: target.carbs_g },
    { name: "Fat", eaten: totals.fat_g, goal: target.fat_g },
  ];
  return (
    <Stack gap={8}>
      {value ? (
        <Txt accessibilityRole="summary" tone={over ? "warn" : "ink"}><Txt tone={over ? "warn" : "ink"} variant="metricMain">{value}</Txt><Txt tone={over ? "warn" : "ink"} variant="section">{"  "}{words}</Txt></Txt>
      ) : (
        <Txt accessibilityRole="summary" variant="h1">{remaining}</Txt>
      )}
      <ProgressBar color={over ? colors.warn : colors.accent} label="Calories eaten" value={progressPercent(totals.kcal, target.kcal) / 100} />
      <Txt tone="muted" variant="small">{number(totals.kcal)} eaten of {number(target.kcal)} kcal{plannedKcal > 0 ? ` · +${number(plannedKcal)} planned` : ""}</Txt>
      <Row gap={12}>
        {macros.map((macro) => (
          <Stack gap={0} key={macro.name} style={{ flex: 1 }}>
            <Txt tone="muted" variant="small">{macro.name}</Txt>
            <Txt weight="semibold">{number(macro.eaten)}/{formatGrams(macro.goal)}</Txt>
          </Stack>
        ))}
      </Row>
      <Row style={{ marginLeft: -8, marginBottom: -8 }}><TextLink onPress={() => router.push({ pathname: "/glossary", params: { term: "Macros" } })} tall tone="muted">What are macros?</TextLink></Row>
    </Stack>
  );
}

// Eaten, target, and left for one day (web: DayTotals in src/components/today-summary.tsx).
// plannedKcal: meals saved for the day but not ticked as eaten yet. They are not in the totals.
export function DayTotals({ target, totals, plannedKcal = 0 }: { target: DailyTargets | null; totals: MealTotals; plannedKcal?: number }) {
  const { colors } = useTheme();
  if (!target) {
    return (
      <Txt tone="muted">
        Totals need a saved calorie target. <TextLink onPress={() => router.push("/start")}>Set up a target</TextLink>, then save it to your account.
      </Txt>
    );
  }
  const left = remainingTargets(target, totals);
  // Rounded like the text, so a colour never says "over" next to "Target reached".
  const caloriesOver = Math.round(left.kcal) < 0;
  // Fiber is null when any food that day has no fiber value, so a partial total is never shown.
  const tiles = [
    { name: "Protein", eaten: totals.protein_g as number | null, goal: target.protein_g, left: left.protein_g as number | null, primary: true },
    { name: "Carbs", eaten: totals.carbs_g as number | null, goal: target.carbs_g, left: left.carbs_g as number | null },
    { name: "Fat", eaten: totals.fat_g as number | null, goal: target.fat_g, left: left.fat_g as number | null },
    { name: "Fiber", eaten: totals.fiber_incomplete ? null : totals.fiber_g, goal: target.fiber_g, left: left.fiber_g },
  ];

  return (
    <Stack gap={16}>
      <Stack gap={8}>
        <Row style={{ justifyContent: "space-between", alignItems: "baseline" }} wrap>
          <Txt accessibilityRole="summary">
            <Txt variant="metric">{number(totals.kcal)}</Txt>
            <Txt tone="muted">  of {number(target.kcal)} kcal</Txt>
          </Txt>
          <Txt tone={caloriesOver ? "warn" : "ink"} weight="semibold">{describeRemaining(target.kcal - totals.kcal, "kcal")}</Txt>
        </Row>
        <ProgressBar color={caloriesOver ? colors.warn : colors.accent} label="Calories eaten" value={progressPercent(totals.kcal, target.kcal) / 100} />
        {plannedKcal > 0 ? <Txt tone="muted" variant="small">+{number(plannedKcal)} kcal planned, not ticked as eaten yet.</Txt> : null}
      </Stack>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {tiles.map((tile) => {
          const over = tile.left !== null && Math.round(tile.left) < 0;
          return (
            <Tile key={tile.name} style={{ flexBasis: "46%", flexGrow: 1, gap: 4 }}>
              <Txt tone="muted" variant="small">{tile.name}</Txt>
              <Txt style={{ fontSize: tile.eaten === null ? 16 : tile.primary ? 24 : 18, lineHeight: tile.primary ? 32 : 28, fontVariant: ["tabular-nums"] }} weight="medium">
                {tile.eaten === null ? "Incomplete" : formatGrams(tile.eaten)}
              </Txt>
              <Txt tone="muted" variant="small">of {formatGrams(tile.goal)}</Txt>
              {tile.eaten !== null ? (
                <>
                  <ProgressBar color={over ? colors.warn : colors.accent} height={8} value={progressPercent(tile.eaten, tile.goal) / 100} />
                  <Txt tone={over ? "warn" : "ink"} weight="semibold">{describeRemaining(tile.goal - tile.eaten, "g")}</Txt>
                </>
              ) : null}
            </Tile>
          );
        })}
      </View>
      {totals.fiber_incomplete ? <Txt tone="muted" variant="small">Some foods have no fiber listed, so fiber is not totalled.</Txt> : null}
    </Stack>
  );
}
