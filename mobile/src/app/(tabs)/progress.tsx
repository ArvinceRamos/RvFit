import { useRef, useState, type ReactNode } from "react";
import { Pressable, View, type ScrollView } from "react-native";
import { formatSleepMinutes } from "@/lib/activity/progress";
import { checkInReady } from "@/lib/check-in";
import { workoutsNote } from "@/lib/progress";
import { progressAnswer } from "@/lib/progress-answer";
import { loadProgress } from "@/lib/progress-data";
import { goalPaceLabel } from "@/lib/target-options";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { Icon } from "~/components/icon";
import { Card, Row, Stack, Txt } from "~/components/ui";
import { BurnedTodayCard, OtherActivityCard, StepsSleepCard } from "~/features/activity-cards";
import { CheckInCard } from "~/features/check-in-card";
import { FailedBlock } from "~/features/failed-block";
import { ActivityListCard, AnswerCard, KcalStrip, StrengthCard, WeighInForm, WeightCard, WeightChartCard, WorkoutBars, WorkoutsRingTile } from "~/features/progress-cards";
import { clockNow } from "~/lib/clock";
import { keys } from "~/lib/query";
import { sharedClient } from "~/lib/supabase";
import { useScreenData } from "~/lib/use-screen-data";
import { useTheme } from "~/theme/theme";

// Progress (web: /progress) leads with the answer, the weight chart and the weigh-in form, whose button is the only
// main one. Training and Activity are closed. Each block fails alone, and a list with nothing in it is left out.
export default function Progress() {
  const { today, now } = clockNow();
  const screen = useScreenData([...keys.progress, today], () => loadProgress(sharedClient, today, now));
  const [keepCheckIn, setKeepCheckIn] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const checkInY = useRef(0);
  const scrollTo = (y: number) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });

  if (screen.loading) return <LoadingView label="Loading progress…" />;
  if (!screen.data) return <ErrorView message={screen.error ?? "Your progress could not be loaded."} offline={screen.offline} onRetry={screen.retry} />;
  const { trend, history, weeks, plannedDays, strength, goal, pace, checkIn, chart, kcalDays, targetKcal, activity, todayActivity } = screen.data;
  // Every weight carries its unit, so kg is still true when the saved units could not be read.
  const unitsFailed = screen.data.units === "error";
  const units = screen.data.units === "error" ? "metric" : screen.data.units;
  const shownCheckIn = checkIn && checkIn !== "error" && (keepCheckIn || checkInReady(checkIn)) ? checkIn : null;

  return (
    <Screen onRefresh={screen.refresh} refreshing={screen.refreshing} scrollRef={scrollRef} topInset>
      <Txt variant="title">Progress</Txt>
      <AnswerCard
        answer={progressAnswer({ checkIn, chart, units, now })}
        goalLabel={goalPaceLabel(goal, pace)}
        onCheckIn={shownCheckIn ? () => scrollTo(checkInY.current) : undefined}
        unitsFailed={unitsFailed}
      />
      <WeightChartCard hasWeighIns={history === "error" || history.some((row) => row.weight_kg !== null)} initialPoints={chart} now={now} units={units} />
      {/* A number typed in the wrong unit would be saved wrong, so without the units there is no form. */}
      {unitsFailed ? <FailedBlock title="Add a weigh-in" what="Your units" /> : <WeighInForm preferredUnits={units} />}
      {shownCheckIn ? (
        <View onLayout={(event) => { checkInY.current = event.nativeEvent.layout.y; }}>
          <CheckInCard checkIn={shownCheckIn} onSaved={() => setKeepCheckIn(true)} units={units} />
        </View>
      ) : null}
      {checkIn === "error" ? <FailedBlock title="Target check-in" what="Your check-in" /> : null}
      <WeightCard history={history} now={now} trend={trend} units={units} />
      {kcalDays === "error" ? <FailedBlock title="Calories, last 7 days" what="Your meals" /> : <KcalStrip days={kcalDays} targetKcal={targetKcal} />}

      <Group failed={weeks === "error" || plannedDays === "error" || strength === "error"} note={weeks === "error" ? "Could not be loaded" : workoutsNote(weeks[0].count, plannedDays)} title="Training">
        {weeks === "error" ? <FailedBlock title="Workouts" what="Your workouts" /> : (
          <>
            <WorkoutBars weeks={weeks} />
            <WorkoutsRingTile plannedDays={plannedDays} week={weeks[0]} />
          </>
        )}
        {strength === "error" ? <FailedBlock title="Strength" what="Your strength list" /> : <StrengthCard strength={strength} units={units} />}
      </Group>

      <Group failed={activity === "error" || Object.values(todayActivity).includes("error")} note="Steps, sleep, burned" title="Activity">
        {activity === "error" ? <FailedBlock title="Steps and sleep, last 7 days" what="Your steps and sleep" /> : (
          <>
            <ActivityListCard block={activity.steps} format={(value) => value.toLocaleString("en-US")} title="Steps" />
            <ActivityListCard block={activity.sleep} format={formatSleepMinutes} title="Sleep" />
          </>
        )}
        {/* For information only: burned calories never change the target or what is left. */}
        {todayActivity.burn === "error" ? <FailedBlock title="Burned today (estimate)" what="Your burned calories" /> : <BurnedTodayCard burn={todayActivity.burn} />}
        {/* Without today's saved numbers an empty form would look as if nothing was saved. */}
        {todayActivity.daily === "error"
          ? <FailedBlock title="Steps and sleep" what="Today's steps and sleep" />
          : <StepsSleepCard sleepMinutes={todayActivity.daily.sleep_minutes} steps={todayActivity.daily.steps} />}
        <OtherActivityCard entries={todayActivity.entries} />
      </Group>
    </Screen>
  );
}

// A closed part of the screen: a row that opens the cards under it. It is open when one of its reads failed, so a
// failure is never hidden behind a closed row.
function Group({ title, note, failed, children }: { title: string; note: string; failed: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  const [chosen, setChosen] = useState<boolean>();
  const open = chosen ?? failed;
  return (
    <Stack gap={16}>
      <Pressable accessibilityLabel={`${title}, ${note}`} accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setChosen(!open)}>
        <Card compact>
          <Row gap={8} style={{ minHeight: 44 }}>
            <Txt style={{ flex: 1 }} variant="section">{title}</Txt>
            <Txt tone="muted" variant="small">{note}</Txt>
            <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}><Icon color={colors.muted} name="chevron-right" /></View>
          </Row>
        </Card>
      </Pressable>
      {open ? children : null}
    </Stack>
  );
}
