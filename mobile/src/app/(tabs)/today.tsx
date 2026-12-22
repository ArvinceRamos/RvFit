import { router } from "expo-router";
import { View } from "react-native";
import { loadDashboard, type WorkoutPreview } from "@/lib/dashboard-data";
import { formatShortDay } from "@/lib/calendar-date";
import { greeting } from "@/lib/display-name";
import { mealName } from "@/lib/meal-name";
import { formatGrams, formatKcal, tickText } from "@/lib/remaining-format";
import { isFirstVisit } from "@/lib/setup-steps";
import type { DailyTargets } from "@/lib/suggestions";
import type { NextUp } from "@/lib/workouts/next-up";
import { Icon, type IconName } from "~/components/icon";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { Button, Card, Divider, IconButton, Row, Stack, TextLink, Txt } from "~/components/ui";
import { CaloriesLeft } from "~/features/day-totals";
import { FailedBlock } from "~/features/failed-block";
import { LogAgain } from "~/features/log-again";
import { MealEatenToggle } from "~/features/meal-eaten-toggle";
import { DraftSaver, NextStepCard, SetupCard } from "~/features/today-cards";
import { WeekRecap, WeekStrip } from "~/features/week-strip";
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

// The end of setup, in place of the usual blocks until the first meal or workout is saved (web: PlanReadyCard).
function PlanReadyCard({ target, nextUp, restUntil, preview }: { target: DailyTargets; nextUp: Extract<NextUp, { status: "next" }>; restUntil: string | null; preview: WorkoutPreview | null }) {
  const { colors } = useTheme();
  const macros = [["Protein", target.protein_g], ["Carbs", target.carbs_g], ["Fat", target.fat_g]] as const;
  return (
    <Card>
      <Stack gap={24}>
        <Row gap={12}>
          <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent }}>
            <Icon color={colors.onAccent} name="check" size={20} strokeWidth={3} />
          </View>
          <Txt variant="h1">Your plan is ready</Txt>
        </Row>
        <Stack gap={16}>
          <Stack gap={4}>
            <Txt tone="muted" variant="small">Your target every day</Txt>
            <Txt><Txt variant="metricMain">{Math.round(target.kcal).toLocaleString("en-US")}</Txt><Txt variant="section">{"  "}kcal</Txt></Txt>
          </Stack>
          <Row align="flex-start" gap={16}>
            {macros.map(([name, grams]) => (
              <Stack gap={0} key={name} style={{ flex: 1 }}>
                <Txt tone="muted" variant="small">{name}</Txt>
                <Txt weight="semibold">{formatGrams(grams)}</Txt>
              </Stack>
            ))}
          </Row>
          <Stack gap={8}>
            <Button full onPress={() => router.push("/meal/new")}>Add your first meal</Button>
            <Button full onPress={() => router.push("/meal/plan")} variant="ghost">Or plan a full day of meals</Button>
          </Stack>
        </Stack>
        <Divider />
        <Stack gap={12}>
          <Stack gap={4}>
            <Txt tone="muted" variant="small">Your first workout</Txt>
            <Txt variant="section">{nextUp.dayName}</Txt>
            {restUntil ? <Txt tone="muted" variant="small">Suggested for {restUntil}. Any day is fine.</Txt> : null}
          </Stack>
          <Exercises preview={preview} />
          <Button full onPress={() => router.push(`/workout/new?day=${nextUp.dayKey}`)} variant="secondary">Start workout</Button>
        </Stack>
      </Stack>
    </Card>
  );
}

// Today (web: /dashboard) in four blocks: calories left, meals, workout, and one next step. Add food is the
// only primary button. The same loader as the web page, run with the phone's date and clock.
export default function Today() {
  const user = useUser();
  const { today, now } = clockNow();
  const screen = useScreenData([...keys.dashboard, today], () => loadDashboard(sharedClient, today, now));
  const firstVisit = screen.data ? isFirstVisit(screen.data.setup) : false;

  const hello = greeting(user.user_metadata);
  // The strip has nothing to show on a first visit, beside "Your plan is ready", or when Today could not be read.
  const strip = screen.data && !firstVisit && !screen.data.planReady ? screen.data.week : null;
  const header = (
    <Row align="flex-start" style={{ justifyContent: "space-between" }}>
      <Stack gap={4} style={{ flex: 1 }}>
        <Txt variant="title">Today</Txt>
        <Txt tone="muted" variant="small">{hello ? `${hello}\n` : ""}{formatShortDay(today)}</Txt>
      </Stack>
      {strip ? <WeekStrip {...strip} /> : firstVisit ? null : <Button onPress={() => router.push("/week")} variant="secondary">This week</Button>}
    </Row>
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

  const { target, totals, planned_kcal, meals, usualMeals, workout, setup, planReady, checkIn, recap } = screen.data;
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
  if (planReady && target && nextUp?.status === "next") {
    return (
      <Screen onRefresh={screen.refresh} refreshing={screen.refreshing} topInset>
        {header}
        <DraftSaver />
        <PlanReadyCard nextUp={nextUp} preview={preview} restUntil={restUntil} target={target} />
        <NextStepCard checkIn={checkIn} setup={setup} />
      </Screen>
    );
  }

  return (
    <Screen onRefresh={screen.refresh} refreshing={screen.refreshing} topInset>
      {header}
      {recap ? <WeekRecap text={recap} /> : null}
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
                <MealEatenToggle
                  answer={tickText(meal.totals, totals.protein_g, target?.protein_g ?? null)}
                  detail={`${formatKcal(meal.totals.kcal)}${meal.eaten ? "" : " · planned"}`}
                  eaten={meal.eaten}
                  future={false}
                  label={meal.label}
                  mealId={meal.id}
                >
                  {mealName(meal.items) || meal.label}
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
