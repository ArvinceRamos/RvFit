import { router } from "expo-router";
import { progressPercent } from "@/lib/remaining-format";
import { loadWeek } from "@/lib/week-data";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { Badge, Card, ProgressBar, Row, Stack, TextLink, Txt } from "~/components/ui";
import { clockNow } from "~/lib/clock";
import { keys } from "~/lib/query";
import { sharedClient } from "~/lib/supabase";
import { useScreenData } from "~/lib/use-screen-data";
import { useTheme } from "~/theme/theme";

const weekdayFormat = new Intl.DateTimeFormat("en", { weekday: "long" });
const shortFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
const kcal = (value: number) => Math.round(value).toLocaleString("en-US");

function dayParts(date: string): { weekday: string; short: string } {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(year, month - 1, day);
  return { weekday: weekdayFormat.format(value), short: shortFormat.format(value) };
}

// This week, Monday to Sunday (web: /week). Read-only: it shows what is saved and the suggested week.
export default function Week() {
  const { colors } = useTheme();
  const { today } = clockNow();
  const screen = useScreenData([...keys.week, today], () => loadWeek(sharedClient, today));
  if (screen.loading) return <LoadingView label="Loading your week…" />;
  if (!screen.data) return <ErrorView message={screen.error ?? "Your week could not be loaded."} offline={screen.offline} onRetry={screen.retry} />;
  const { target, days, plan } = screen.data;

  return (
    <Screen onRefresh={screen.refresh} refreshing={screen.refreshing}>
      <Txt tone="muted" variant="small">Monday to Sunday. Workout days follow a suggested week; you can train on any day that suits you.</Txt>
      {days.map((day) => {
        const { weekday, short } = dayParts(day.date);
        const isToday = day.date === today;
        const over = day.target_kcal !== null && day.totals.kcal > day.target_kcal;
        return (
          <Card key={day.date} style={isToday ? { borderColor: colors.accentText, borderWidth: 2 } : undefined}>
            <Stack gap={12}>
              <Row style={{ justifyContent: "space-between" }}>
                <Txt variant="h2">{weekday} <Txt tone="muted" variant="small">{short}</Txt></Txt>
                {isToday ? (
                  <Badge>Today</Badge>
                ) : null}
              </Row>
              {day.suggested ? (
                <Txt tone="muted" variant="small">
                  {day.suggested.kind === "training" ? <>Suggested: <Txt weight="semibold">{day.suggested.name}</Txt></> : "Rest day"}
                </Txt>
              ) : null}
              {day.meal_count === 0 ? (
                <Txt tone="muted">No meals saved</Txt>
              ) : day.date > today ? (
                // Future days can only hold planned meals, which are not eaten yet.
                <Txt tone="muted">{day.meal_count} planned · {kcal(day.planned_kcal)} kcal</Txt>
              ) : (
                <Stack gap={8}>
                  <Txt>
                    <Txt weight="semibold">{kcal(day.totals.kcal)} kcal</Txt>
                    <Txt tone="muted"> eaten{day.target_kcal !== null ? ` of ${kcal(day.target_kcal)} kcal` : ""} · {day.eaten_count === day.meal_count ? `${day.meal_count} ${day.meal_count === 1 ? "meal" : "meals"}` : `${day.eaten_count} of ${day.meal_count} eaten`}</Txt>
                  </Txt>
                  {day.target_kcal !== null ? <ProgressBar color={over ? colors.warn : colors.accent} value={progressPercent(day.totals.kcal, day.target_kcal) / 100} /> : null}
                </Stack>
              )}
              {day.workouts.length === 0 ? (
                <Txt tone="muted">No workout logged</Txt>
              ) : (
                day.workouts.map((workout) => (
                  <Txt key={workout.id}>
                    <TextLink onPress={() => router.push(`/workout/${workout.id}`)}>{workout.day_name}</TextLink>
                    <Txt tone="muted"> · {workout.set_count} {workout.set_count === 1 ? "set" : "sets"}</Txt>
                  </Txt>
                ))
              )}
            </Stack>
          </Card>
        );
      })}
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
