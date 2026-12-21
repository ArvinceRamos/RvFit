import { router } from "expo-router";
import { loadDashboard } from "@/lib/dashboard-data";
import { greeting } from "@/lib/display-name";
import { formatKcal } from "@/lib/remaining-format";
import { isFirstVisit } from "@/lib/setup-steps";
import { Icon, type IconName } from "~/components/icon";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { Button, Card, Row, Stack, TextLink, Txt } from "~/components/ui";
import { CaloriesLeft } from "~/features/day-totals";
import { FailedBlock } from "~/features/failed-block";
import { MealEatenToggle } from "~/features/meal-eaten-toggle";
import { DraftSaver, NextStepCard, SetupCard } from "~/features/today-cards";
import { useUser } from "~/lib/auth";
import { clockNow } from "~/lib/clock";
import { keys } from "~/lib/query";
import { sharedClient } from "~/lib/supabase";
import { useScreenData } from "~/lib/use-screen-data";
import { useTheme } from "~/theme/theme";

function CardTitle({ icon, children }: { icon: IconName; children: string }) {
  const { colors } = useTheme();
  return (
    <Row gap={8}>
      <Icon color={colors.accentText} name={icon} size={20} />
      <Txt variant="section">{children}</Txt>
    </Row>
  );
}

// Today (web: /dashboard) in four blocks: calories left, meals, workout, and one next step. Add food is the
// only primary button. The same loader as the web page, run with the phone's date and clock.
export default function Today() {
  const user = useUser();
  const { today, now } = clockNow();
  const screen = useScreenData([...keys.dashboard, today], () => loadDashboard(sharedClient, today, now));
  const firstVisit = screen.data ? isFirstVisit(screen.data.setup) : false;

  const header = (
    <Stack gap={4}>
      <Row style={{ justifyContent: "space-between" }}>
        <Txt variant="title">Today</Txt>
        {firstVisit ? null : <TextLink onPress={() => router.push("/week")}>This week</TextLink>}
      </Row>
      <Txt tone="muted" variant="small">{greeting(user.user_metadata)}</Txt>
    </Stack>
  );
  const addFood = <Button icon="plus" onPress={() => router.push("/meal/new")}>Add food</Button>;

  if (screen.loading) return <LoadingView label="Loading Today…" />;
  if (screen.error || !screen.data) {
    return screen.offline ? <ErrorView message="" offline onRetry={screen.retry} /> : (
      <Screen onRefresh={screen.refresh} refreshing={screen.refreshing} topInset>
        {header}
        <Card danger><Txt tone="danger">{screen.error ?? "Today could not be loaded. Please try again."}</Txt></Card>
        <Button onPress={screen.retry} variant="secondary">Try again</Button>
        {addFood}
      </Screen>
    );
  }

  const { target, totals, planned_kcal, meals, workout, setup, checkIn } = screen.data;
  const { logged, nextUp, restUntil } = workout === "error" ? { logged: [], nextUp: null, restUntil: null } : workout;
  if (firstVisit) {
    return (
      <Screen onRefresh={screen.refresh} refreshing={screen.refreshing} topInset>
        {header}
        <DraftSaver />
        <SetupCard flags={setup} />
      </Screen>
    );
  }

  return (
    <Screen onRefresh={screen.refresh} refreshing={screen.refreshing} topInset>
      {header}
      <DraftSaver />

      <Card>
        <CaloriesLeft plannedKcal={planned_kcal} target={target} totals={totals} />
      </Card>

      <Card>
        <Stack gap={8}>
          {/* The button sits beside the heading, so a long list of meals never pushes it off the screen. */}
          <Row style={{ justifyContent: "space-between" }}>
            <CardTitle icon="meals">Meals</CardTitle>
            {addFood}
          </Row>
          {meals.length === 0 ? (
            <Txt tone="muted" variant="small">No meals saved today.</Txt>
          ) : (
            meals.map((meal) => (
              <Row key={meal.id} style={{ justifyContent: "space-between" }}>
                <MealEatenToggle eaten={meal.eaten} future={false} label={meal.label} mealId={meal.id}>
                  <Txt style={{ flex: 1 }} variant="small">
                    <Txt variant="small" weight="bold">{meal.label}</Txt>
                    <Txt tone="muted" variant="small"> · {formatKcal(meal.totals.kcal)}{meal.eaten ? "" : " · planned"}</Txt>
                  </Txt>
                </MealEatenToggle>
                <Button accessibilityLabel={`Edit ${meal.label}`} onPress={() => router.push(`/meal/${meal.id}`)} variant="ghost">Edit</Button>
              </Row>
            ))
          )}
        </Stack>
      </Card>

      {/* Without a training plan there is nothing to show here: the next step below asks for one. */}
      {workout === "error" ? <FailedBlock title="Workout" what="Your workout" /> : null}
      {nextUp || logged.length > 0 ? (
        <Card>
          <Stack gap={10}>
            <CardTitle icon="workouts">Workout</CardTitle>
            {logged.length > 0 ? (
              logged.map((log) => (
                <Row key={log.id} style={{ justifyContent: "space-between" }}>
                  <Txt style={{ flex: 1 }} variant="small">
                    <Txt variant="small" weight="bold">{log.day_name}</Txt>
                    <Txt tone="muted" variant="small"> · {log.set_count} {log.set_count === 1 ? "set" : "sets"}</Txt>
                  </Txt>
                  <Button accessibilityLabel={`Edit ${log.day_name}`} onPress={() => router.push(`/workout/${log.id}`)} variant="ghost">Edit</Button>
                </Row>
              ))
            ) : nextUp?.status === "next" && restUntil ? (
              <Stack gap={4}>
                <Txt weight="semibold">Rest day</Txt>
                <Txt tone="muted" variant="small">Next: {nextUp.dayName} on {restUntil} · {nextUp.done} of {nextUp.planned} done this week</Txt>
                <TextLink onPress={() => router.push(`/workout/new?day=${nextUp.dayKey}`)}>Train today instead</TextLink>
              </Stack>
            ) : nextUp?.status === "next" ? (
              <Stack gap={8}>
                <Txt tone="muted" variant="small">Next up · {nextUp.done} of {nextUp.planned} done this week</Txt>
                <Button onPress={() => router.push(`/workout/new?day=${nextUp.dayKey}`)} variant="secondary">{`Log ${nextUp.dayName}`}</Button>
              </Stack>
            ) : (
              <Txt tone="muted" variant="small">All {nextUp?.planned} planned workouts are done this week. Rest well. <TextLink onPress={() => router.push("/train")}>See your plan</TextLink></Txt>
            )}
          </Stack>
        </Card>
      ) : null}

      <NextStepCard checkIn={checkIn} setup={setup} />
    </Screen>
  );
}
