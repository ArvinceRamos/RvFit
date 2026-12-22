import { router } from "expo-router";
import { loadDashboard, type WorkoutPreview } from "@/lib/dashboard-data";
import { todayLine } from "@/lib/display-name";
import { mealName } from "@/lib/meal-name";
import { formatKcal } from "@/lib/remaining-format";
import { isFirstVisit } from "@/lib/setup-steps";
import { Icon, type IconName } from "~/components/icon";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { Button, Card, IconButton, Row, Stack, TextLink, Txt } from "~/components/ui";
import { CaloriesLeft } from "~/features/day-totals";
import { FailedBlock } from "~/features/failed-block";
import { LogAgain } from "~/features/log-again";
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

// The first exercises of the next workout. When they could not be read there is only the button.
function Exercises({ preview }: { preview: WorkoutPreview | null }) {
  if (!preview) return null;
  return (
    <Stack gap={8}>
      {preview.exercises.map((exercise) => (
        <Row gap={12} key={exercise.name} style={{ justifyContent: "space-between" }} wrap>
          <Txt weight="semibold">{exercise.name}</Txt>
          <Txt tone="muted" variant="small">{exercise.sets}</Txt>
        </Row>
      ))}
      {preview.more > 0 ? <Txt tone="muted" variant="small">and {preview.more} more</Txt> : null}
    </Stack>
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
        {firstVisit ? null : <Button onPress={() => router.push("/week")} variant="secondary">This week</Button>}
      </Row>
      <Txt tone="muted" variant="small">{todayLine(user.user_metadata, today)}</Txt>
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

  const { target, totals, planned_kcal, meals, usualMeals, workout, setup, checkIn } = screen.data;
  const { logged, nextUp, restUntil, preview } = workout === "error" ? { logged: [], nextUp: null, restUntil: null, preview: null } : workout;
  // The card is named after the workout to do, so it says what is next at a glance.
  const workoutTitle = logged.length > 0 || nextUp?.status !== "next" ? "Workout" : restUntil ? "Rest day" : nextUp.dayName;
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
        <Stack gap={4}>
          {/* The button sits beside the heading, so a long list of meals never pushes it off the screen. */}
          <Row style={{ justifyContent: "space-between" }}>
            <CardTitle icon="meals">Meals</CardTitle>
            {addFood}
          </Row>
          {meals.length === 0 ? (
            <Txt tone="muted">No meals saved today.</Txt>
          ) : (
            meals.map((meal) => (
              <Row gap={8} key={meal.id} style={{ justifyContent: "space-between", minHeight: 52 }}>
                <MealEatenToggle eaten={meal.eaten} future={false} label={meal.label} mealId={meal.id}>
                  <Stack gap={0} style={{ flex: 1 }}>
                    <Txt weight="semibold">{mealName(meal.items) || meal.label}</Txt>
                    <Txt tone="muted" variant="small">{meal.label} · {formatKcal(meal.totals.kcal)}{meal.eaten ? "" : " · planned"}</Txt>
                  </Stack>
                </MealEatenToggle>
                <IconButton icon="chevron-right" label={`Edit ${meal.label}`} onPress={() => router.push(`/meal/${meal.id}`)} style={{ marginRight: -12 }} />
              </Row>
            ))
          )}
          <LogAgain meals={usualMeals} />
        </Stack>
      </Card>

      {/* Without a training plan there is nothing to show here: the next step below asks for one. */}
      {workout === "error" ? <FailedBlock title="Workout" what="Your workout" /> : null}
      {nextUp || logged.length > 0 ? (
        <Card>
          <Stack gap={12}>
            <CardTitle icon="workouts">{workoutTitle}</CardTitle>
            {logged.length > 0 ? (
              logged.map((log) => (
                <Row key={log.id} style={{ justifyContent: "space-between" }}>
                  <Txt style={{ flex: 1 }}>
                    <Txt weight="semibold">{log.day_name}</Txt>
                    <Txt tone="muted"> · {log.set_count} {log.set_count === 1 ? "set" : "sets"}</Txt>
                  </Txt>
                  <IconButton icon="edit" label={`Edit ${log.day_name}`} onPress={() => router.push(`/workout/${log.id}`)} style={{ marginRight: -12 }} />
                </Row>
              ))
            ) : nextUp?.status === "next" && restUntil ? (
              <Stack gap={12}>
                <Txt style={{ marginTop: -8 }} tone="muted" variant="small">Next workout: {nextUp.dayName} on {restUntil} · {nextUp.done} of {nextUp.planned} done this week</Txt>
                <Exercises preview={preview} />
                <Button full onPress={() => router.push(`/workout/new?day=${nextUp.dayKey}`)} variant="secondary">Train today instead</Button>
              </Stack>
            ) : nextUp?.status === "next" ? (
              <Stack gap={12}>
                <Txt style={{ marginTop: -8 }} tone="muted" variant="small">Next workout · {nextUp.done} of {nextUp.planned} done this week</Txt>
                <Exercises preview={preview} />
                <Button full onPress={() => router.push(`/workout/new?day=${nextUp.dayKey}`)} variant="secondary">Start workout</Button>
              </Stack>
            ) : (
              <Txt tone="muted">All {nextUp?.planned} planned workouts are done this week. Rest well. <TextLink onPress={() => router.push("/train")}>See your plan</TextLink></Txt>
            )}
          </Stack>
        </Card>
      ) : null}

      <NextStepCard checkIn={checkIn} setup={setup} />
    </Screen>
  );
}
