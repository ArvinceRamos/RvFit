import { router } from "expo-router";
import type { MealTotals } from "@/lib/meal";
import type { DailyTargets } from "@/lib/suggestions";
import { describeFiber, describeMacroLeft, describeRemaining, formatGrams, progressPercent } from "@/lib/remaining-format";
import { ProgressBar, Row, Stack, TextLink, Txt } from "~/components/ui";
import { useTheme } from "~/theme/theme";

const number = (value: number) => (Math.round(value) || 0).toLocaleString("en-US");

// plannedKcal: meals saved for the day but not ticked as eaten yet. They are not in the totals.
type Totals = { target: DailyTargets | null; totals: MealTotals; plannedKcal: number };

function NoTarget() {
  return (
    <Txt tone="muted">
      Totals need a saved calorie target. <TextLink onPress={() => router.push("/start")}>Set up a target</TextLink>, then save it to your account.
    </Txt>
  );
}

// "1,233 kcal left" with the number large and the words beside it. "Target reached" has no number.
function BigRemaining({ kcal, main }: { kcal: number; main?: boolean }) {
  const tone = Math.round(kcal) < 0 ? "warn" : "ink";
  const text = describeRemaining(kcal, "kcal");
  const [, value, words] = /^([\d,]+) (.+)$/.exec(text) ?? [];
  if (!value) return <Txt accessibilityRole="summary" variant="h1">{text}</Txt>;
  return (
    <Txt accessibilityRole="summary" tone={tone}>
      <Txt tone={tone} variant={main ? "metricMain" : "metric"}>{value}</Txt>
      <Txt tone={tone} variant={main ? "section" : "body"} weight="medium">{"  "}{words}</Txt>
    </Txt>
  );
}

function CaloriesBar({ target, totals }: { target: DailyTargets; totals: MealTotals }) {
  const { colors } = useTheme();
  const over = Math.round(target.kcal - totals.kcal) < 0;
  return <ProgressBar color={over ? colors.warn : colors.accent} height={10} label="Calories eaten" value={progressPercent(totals.kcal, target.kcal) / 100} />;
}

// Today's calories left, with one bar for the day and one for each macro (web: CaloriesLeft in src/components/today-summary.tsx).
export function CaloriesLeft({ target, totals, plannedKcal }: Totals) {
  const { colors } = useTheme();
  if (!target) return <NoTarget />;
  const macros = [
    { name: "Protein", eaten: totals.protein_g, goal: target.protein_g },
    { name: "Carbs", eaten: totals.carbs_g, goal: target.carbs_g },
    { name: "Fat", eaten: totals.fat_g, goal: target.fat_g },
  ];
  return (
    <Stack gap={12}>
      <Stack gap={4}>
        <BigRemaining kcal={target.kcal - totals.kcal} main />
        <Txt tone="muted" variant="small">{number(totals.kcal)} of {number(target.kcal)} eaten{plannedKcal > 0 ? ` · +${number(plannedKcal)} planned` : ""}</Txt>
      </Stack>
      <CaloriesBar target={target} totals={totals} />
      <Row align="flex-start" gap={16} style={{ marginTop: 4 }}>
        {macros.map((macro) => {
          const over = Math.round(macro.goal - macro.eaten) < 0;
          return (
            <Stack gap={8} key={macro.name} style={{ flex: 1 }}>
              <Stack gap={0}>
                <Txt tone="muted" variant="small">{macro.name}</Txt>
                <Txt accessibilityLabel={`${describeMacroLeft(macro.goal - macro.eaten)}, ${formatGrams(macro.eaten)} of ${formatGrams(macro.goal)} eaten`} tone={over ? "warn" : "ink"} weight="semibold">
                  {describeMacroLeft(macro.goal - macro.eaten)}
                </Txt>
              </Stack>
              <ProgressBar color={over ? colors.warn : colors.accentSoft} height={6} label={`${macro.name} eaten`} value={progressPercent(macro.eaten, macro.goal) / 100} />
            </Stack>
          );
        })}
      </Row>
    </Stack>
  );
}

// What is left on Food, with the day's fiber, which is only shown here (web: FoodToday). Today has the macros.
export function FoodTotals({ target, totals, plannedKcal }: Totals) {
  if (!target) return <NoTarget />;
  return (
    <Stack gap={8}>
      <BigRemaining kcal={target.kcal - totals.kcal} />
      <CaloriesBar target={target} totals={totals} />
      <Txt tone="muted" variant="small">{number(totals.kcal)} of {number(target.kcal)} kcal eaten{plannedKcal > 0 ? ` · +${number(plannedKcal)} planned` : ""}</Txt>
      <Txt>Fiber: <Txt weight="semibold">{describeFiber(totals, target.fiber_g)}</Txt></Txt>
      {totals.fiber_incomplete ? <Txt tone="muted" variant="small">Some foods you ate have no fiber listed.</Txt> : null}
    </Stack>
  );
}
