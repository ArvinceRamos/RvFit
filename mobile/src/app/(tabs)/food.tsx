import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { loadDayTotals, loadMealDays } from "@/lib/meal-days-data";
import { dayPrepList, describeMealDay, mealDaysWindow, type MealDay, type MealDayMeal, type MealDayView } from "@/lib/meal-days";
import { mealName } from "@/lib/meal-name";
import { formatGrams, formatKcal, tickText } from "@/lib/remaining-format";
import { addDays } from "@/lib/week";
import { Icon } from "~/components/icon";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { Alert, Badge, Button, Card, IconButton, Row, Segmented, Stack, Txt } from "~/components/ui";
import { FoodTotals } from "~/features/day-totals";
import { MealEatenToggle } from "~/features/meal-eaten-toggle";
import { confirmAction, useAction } from "~/lib/actions";
import { clockNow } from "~/lib/clock";
import { formatShortDay } from "@/lib/calendar-date";
import { keys } from "~/lib/query";
import { sharedClient, supabase } from "~/lib/supabase";
import { useNoticeParam } from "~/lib/use-notice-param";
import { useScreenData } from "~/lib/use-screen-data";
import { copyMealDay, copyMealToDate, deleteMeal } from "~/services/meals";
import { useTheme } from "~/theme/theme";

const tabs: { value: MealDayView; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "History" },
];

const emptyText: Record<MealDayView, string> = {
  today: "No meals saved today yet.",
  upcoming: `No meals planned for the next ${mealDaysWindow} days.`,
  past: `No meals saved in the last ${mealDaysWindow} days.`,
};

async function loadFood(view: MealDayView, today: string) {
  const [{ data: targetRows, error: targetError }, result, todayTotals] = await Promise.all([
    supabase.from("calorie_targets").select("target_kcal, protein_g, carbs_g, fat_g, fiber_g").order("created_at", { ascending: false }).limit(1),
    loadMealDays(sharedClient, view, today),
    loadDayTotals(sharedClient, today, null),
  ]);
  if (targetError || !result.ok) return { ok: false as const, error: "Your meals could not be loaded. Please try again." };
  const row = targetRows?.[0];
  const target = row
    ? { kcal: Number(row.target_kcal), protein_g: Number(row.protein_g), carbs_g: Number(row.carbs_g), fat_g: Number(row.fat_g), fiber_g: Number(row.fiber_g) }
    : null;
  return { ok: true as const, target, days: result.days, yesterdayToCopy: result.yesterdayToCopy, todayTotals };
}

const savedText: Record<string, string> = {
  meal: "Meal saved.",
  "meal-upcoming": "Meal saved. It is under Upcoming.",
  "meal-past": "Meal saved. It is under History.",
};

// Food (web: /meals): what is left today with one main button (Add food), and one card per day for Today, Upcoming and History.
export default function Food() {
  const saved = useNoticeParam("saved");
  const [view, setView] = useState<MealDayView>("today");
  const { today } = clockNow();
  const screen = useScreenData([...keys.meals, view, today], () => loadFood(view, today));

  if (screen.loading && !screen.data) return <LoadingView label="Loading meals…" />;
  if (screen.error && screen.offline) return <ErrorView message="" offline onRetry={screen.retry} />;
  const data = screen.data;

  return (
    <Screen onRefresh={screen.refresh} refreshing={screen.refreshing} topInset>
      <Txt variant="title">Food</Txt>
      {saved && savedText[saved] ? <Alert tone="success">{savedText[saved]}</Alert> : null}
      {saved === "meal-unticked" ? <Alert tone="warn">Meal saved, but it could not be ticked as eaten. Tick it below.</Alert> : null}
      {saved === "plan" ? <Alert tone="success">{"Your plan is saved. Tick each planned meal when you eat it; only ticked meals count toward the day's totals."}</Alert> : null}

      <Card>
        <Stack gap={12}>
          <Row style={{ justifyContent: "space-between" }}>
            <Txt variant="section">Today</Txt>
            <Button icon="plus" onPress={() => router.push("/meal/new")}>Add food</Button>
          </Row>
          {!data ? null : data.target && !data.todayTotals.ok ? (
            <Alert tone="danger">{"Today's totals are not available right now. Please try again."}</Alert>
          ) : (
            <FoodTotals
              plannedKcal={data.todayTotals.ok ? data.todayTotals.planned.kcal : 0}
              target={data.target}
              totals={data.todayTotals.ok ? data.todayTotals.totals : { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, fiber_incomplete: false }}
            />
          )}
        </Stack>
      </Card>

      {view === "today" && data ? <CopyYesterday count={data.yesterdayToCopy} today={today} /> : null}

      <Segmented label="Meal days" onChange={setView} options={tabs} value={view} />

      {view === "upcoming" ? <Button onPress={() => router.push("/meal/plan")} variant="secondary">Plan meals</Button> : null}

      {screen.error ? (
        <Alert tone="danger">Your meals could not be loaded. Please try again.</Alert>
      ) : !data ? (
        <LoadingView label="Loading meals…" />
      ) : data.days.length === 0 ? (
        <Txt tone="muted">{emptyText[view]}</Txt>
      ) : (
        data.days.map((day) => <DayCard day={day} key={day.date} proteinGoal={data.target?.protein_g ?? null} today={today} />)
      )}

      <Row gap={8} wrap>
        <Button onPress={() => router.push("/foods")} variant="secondary">Browse foods</Button>
        <Button onPress={() => router.push("/food-settings")} variant="secondary">Food settings</Button>
      </Row>
    </Screen>
  );
}

// "Copy yesterday": all of yesterday's meals saved again for today, unticked. Hidden when nothing is left to copy.
function CopyYesterday({ count, today }: { count: number; today: string }) {
  const [done, setDone] = useState<number>();
  const copy = useAction(copyMealDay, "Those meals could not be copied. Please try again.");
  if (done !== undefined) return <Alert tone="success">{`Copied ${done} ${done === 1 ? "meal" : "meals"} from yesterday. Tick each one when you eat it.`}</Alert>;
  if (count === 0) return null;
  return (
    <Stack gap={8}>
      <Button
        loading={copy.pending}
        loadingText="Copying…"
        onPress={async () => {
          const result = await copy.run(addDays(today, -1), today);
          if (result.ok && "count" in result) setDone(result.count);
        }}
        size="sm"
        variant="secondary"
      >
        Copy yesterday
      </Button>
      {copy.error ? <Alert tone="danger">{copy.error}</Alert> : null}
    </Stack>
  );
}

// A closed card shows one summary line; opening it lists the meals. Today starts open.
function DayCard({ day, today, proteinGoal }: { day: MealDay; today: string; proteinGoal: number | null }) {
  const { colors } = useTheme();
  const isToday = day.date === today;
  const [open, setOpen] = useState(isToday);
  // Keep "0 / 1,723 kcal" together when the summary wraps on a narrow phone.
  const nbsp = String.fromCharCode(0xa0);
  const summary = describeMealDay(day, today).replace(/ \/ (\S+) /g, `${nbsp}/${nbsp}$1${nbsp}`);
  return (
    <Card compact>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}>
        <Txt variant="h2">{formatShortDay(day.date)}</Txt>
        {isToday ? (
          <Badge>Today</Badge>
        ) : null}
        <Txt numberOfLines={2} style={{ flex: 1, textAlign: "right" }} tone="muted" variant="small">{summary}</Txt>
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
          <Icon color={colors.muted} name="chevron-right" />
        </View>
      </Pressable>
      {open ? (
        <Stack gap={12} style={{ marginTop: 12 }}>
          {day.meals.map((meal) => <MealRow date={day.date} dayProtein={day.eaten.protein_g} key={meal.id} meal={meal} proteinGoal={proteinGoal} today={today} />)}
          {day.meals.length > 1 ? <PrepList day={day} /> : null}
        </Stack>
      ) : null}
    </Card>
  );
}

// Every food of the day added up, folded so it never pushes the meals away.
function PrepList({ day }: { day: MealDay }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 4, gap: 4 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44 }}>
        <Txt variant="label">Prep for the day</Txt>
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
          <Icon color={colors.muted} name="chevron-right" />
        </View>
      </Pressable>
      {open ? (
        <Stack gap={4} style={{ paddingBottom: 8 }}>
          <Txt tone="muted" variant="small">All meals together, as picked (cooked foods in cooked weight).</Txt>
          {dayPrepList(day).map((food) => (
            <Row key={food.name} style={{ justifyContent: "space-between" }}>
              <Txt style={{ flex: 1 }}>{food.name}</Txt>
              <Txt weight="semibold">{food.grams.toLocaleString("en-US")} g</Txt>
            </Row>
          ))}
        </Stack>
      ) : null}
    </View>
  );
}

function MealRow({ meal, date, today, dayProtein, proteinGoal }: { meal: MealDayMeal; date: string; today: string; dayProtein: number; proteinGoal: number | null }) {
  const { colors } = useTheme();
  const status = meal.eaten ? null : date < today ? "Not eaten" : "Planned";
  const [copied, setCopied] = useState<string>();
  const copy = useAction(copyMealToDate, "That meal could not be copied. Please try again.");
  const remove = useAction(deleteMeal, "The meal could not be deleted. Please try again.");

  async function removeMeal() {
    if (!(await confirmAction({ title: "Delete this meal?", message: `${mealName(meal.items) || meal.label} · ${formatKcal(meal.totals.kcal)}`, confirmLabel: "Yes, delete" }))) return;
    await remove.run(meal.id);
  }

  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8 }}>
      <MealEatenToggle
        answer={tickText(meal.totals, dayProtein, date === today ? proteinGoal : null)}
        badge={status ? <Badge quiet>{status}</Badge> : null}
        detail={`${formatKcal(meal.totals.kcal)} · ${formatGrams(meal.totals.protein_g)} protein`}
        eaten={meal.eaten}
        future={date > today}
        label={meal.label}
        mealId={meal.id}
      >
        {mealName(meal.items) || meal.label}
      </MealEatenToggle>
      {/* Lined up with the meal's name: the 22 px box and its 12 px gap. */}
      <Stack gap={4} style={{ paddingLeft: 34 }}>
        <Txt tone="muted" variant="small">Carbs {formatGrams(meal.totals.carbs_g)} · Fat {formatGrams(meal.totals.fat_g)}</Txt>
        <Txt tone="muted" variant="small">{meal.items.map((item) => `${item.name} ${item.grams} g`).join(" · ")}</Txt>
        <Row gap={0} style={{ marginLeft: -12 }} wrap>
          {date < today ? (
            copied ? (
              <Txt style={{ paddingHorizontal: 12 }} tone="muted" variant="small">Logged as {copied} today.</Txt>
            ) : (
              <Button
                loading={copy.pending}
                loadingText="Logging…"
                onPress={async () => {
                  const result = await copy.run(meal.id, clockNow().today);
                  if (result.ok && "label" in result) setCopied(result.label);
                }}
                size="sm"
                variant="ghost"
              >
                Log again today
              </Button>
            )
          ) : null}
          <IconButton icon="edit" label={`Edit ${meal.label}`} onPress={() => router.push(`/meal/${meal.id}`)} />
          <IconButton disabled={remove.pending} icon="trash" label="Delete" onPress={removeMeal} />
        </Row>
        {copy.error ? <Txt tone="danger">{copy.error}</Txt> : null}
        {remove.error ? <Txt tone="danger">{remove.error}</Txt> : null}
      </Stack>
    </View>
  );
}
