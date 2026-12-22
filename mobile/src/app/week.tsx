import { router } from "expo-router";
import { View } from "react-native";
import { progressPercent } from "@/lib/remaining-format";
import { loadWeek, type WeekDay } from "@/lib/week-data";
import { weekRow } from "@/lib/week-row";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { Card, ProgressBar, Row, Stack, TextLink, Txt } from "~/components/ui";
import { clockNow } from "~/lib/clock";
import { keys } from "~/lib/query";
import { sharedClient } from "~/lib/supabase";
import { useScreenData } from "~/lib/use-screen-data";
import { useTheme } from "~/theme/theme";

const weekdayFormat = new Intl.DateTimeFormat("en", { weekday: "long" });
const shortFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

function dayParts(date: string): { weekday: string; short: string } {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(year, month - 1, day);
  return { weekday: weekdayFormat.format(value), short: shortFormat.format(value) };
}

// One slim row: the day at the left, then food and training.
function DayRow({ day, today, first }: { day: WeekDay; today: string; first: boolean }) {
  const { colors } = useTheme();
  const { weekday, short } = dayParts(day.date);
  const { food, suggestion, empty } = weekRow(day, today);
  const isToday = day.date === today;
  const over = day.target_kcal !== null && day.totals.kcal > day.target_kcal;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 16, minHeight: 64, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: colors.line, backgroundColor: isToday ? colors.selected : "transparent" }}>
      <View accessibilityLabel={`${weekday}, ${short}${isToday ? ", today" : ""}`} accessible style={{ width: 56, alignSelf: "flex-start" }}>
        <Txt weight="semibold">{weekday.slice(0, 3)}</Txt>
        <Txt tone={isToday ? "ink" : "muted"} variant="small" weight={isToday ? "semibold" : "regular"}>{isToday ? "Today" : short}</Txt>
      </View>
      <Stack gap={4} style={{ flex: 1 }}>
        {food ? <Txt tone={day.date > today ? "muted" : "ink"}>{food}</Txt> : null}
        {food && day.date <= today && day.target_kcal !== null ? (
          <ProgressBar color={over ? colors.warn : isToday ? colors.accent : colors.accentSoft} height={isToday ? 10 : 6} value={progressPercent(day.totals.kcal, day.target_kcal) / 100} />
        ) : null}
        {day.workouts.map((workout) => (
          <Txt key={workout.id} tone="muted">
            <TextLink onPress={() => router.push(`/workout/${workout.id}`)}>{workout.day_name}</TextLink>
            {" · "}{workout.set_count} {workout.set_count === 1 ? "set" : "sets"}
          </Txt>
        ))}
        {suggestion ?? empty ? <Txt tone="muted">{suggestion ?? empty}</Txt> : null}
      </Stack>
    </View>
  );
}

// This week, Monday to Sunday (web: /week). Read-only: it shows what is saved and the suggested week.
export default function Week() {
  const { today } = clockNow();
  const screen = useScreenData([...keys.week, today], () => loadWeek(sharedClient, today));
  if (screen.loading) return <LoadingView label="Loading your week…" />;
  if (!screen.data) return <ErrorView message={screen.error ?? "Your week could not be loaded."} offline={screen.offline} onRetry={screen.retry} />;
  const { target, days, plan } = screen.data;

  return (
    <Screen onRefresh={screen.refresh} refreshing={screen.refreshing}>
      <Txt tone="muted" variant="small">Monday to Sunday. Workout days follow a suggested week; you can train on any day that suits you.</Txt>
      <Card style={{ padding: 0, paddingVertical: 0, overflow: "hidden" }}>
        {days.map((day, index) => <DayRow day={day} first={index === 0} key={day.date} today={today} />)}
      </Card>
      {!target ? <Txt tone="muted">Add a saved calorie target to compare each day. <TextLink onPress={() => router.push("/start")}>Set up a target</TextLink></Txt> : null}
      <Card>
        <Stack gap={12}>
          <Txt variant="section">{"This week's plan"}</Txt>
          {plan === null ? (
            <Txt tone="muted">Save your experience, equipment, and training days to see your workout days here. <TextLink onPress={() => router.push("/training-plan")}>Set up training plan</TextLink></Txt>
          ) : (
            plan.days.map((day) => (
              <Row key={day.key} style={{ justifyContent: "space-between" }}>
                <Txt weight="semibold">{day.name}</Txt>
                <Txt tone={day.count > 0 ? "accent" : "muted"} weight={day.count > 0 ? "semibold" : "regular"}>
                  {day.count > 0 ? `Logged ${day.count} ${day.count === 1 ? "time" : "times"}` : "Not logged yet"}
                </Txt>
              </Row>
            ))
          )}
        </Stack>
      </Card>
    </Screen>
  );
}
