import { useRef, useState } from "react";
import { View, type ScrollView } from "react-native";
import { formatSleepMinutes } from "@/lib/activity/progress";
import { calculationConfig } from "@/lib/calc/config";
import { checkInReady } from "@/lib/check-in";
import { progressAnswer } from "@/lib/progress-answer";
import { loadProgress } from "@/lib/progress-data";
import { goalPaceLabel } from "@/lib/target-options";
import { formatWeightKg } from "@/lib/weigh-in";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { Card, Txt } from "~/components/ui";
import { BurnedTodayCard, OtherActivityCard, StepsSleepCard } from "~/features/activity-cards";
import { CheckInCard } from "~/features/check-in-card";
import { FailedBlock } from "~/features/failed-block";
import { ActivityListCard, AnswerCard, KcalStrip, LatestWeightTile, StrengthCard, WeighInForm, WeighInHistory, WeightChartCard, WorkoutBars, WorkoutsRingTile } from "~/features/progress-cards";
import { clockNow } from "~/lib/clock";
import { keys } from "~/lib/query";
import { sharedClient } from "~/lib/supabase";
import { useScreenData } from "~/lib/use-screen-data";

// Progress (web: /progress) leads with the answer: one sentence and the weight chart, then the check-in when it has
// something to say. The rest is grouped under Weight, Training and Activity. Each block fails alone.
export default function Progress() {
  const { today, now } = clockNow();
  const screen = useScreenData([...keys.progress, today], () => loadProgress(sharedClient, today, now));
  const [keepCheckIn, setKeepCheckIn] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const checkInY = useRef(0);
  const weighInY = useRef(0);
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
        onWeighIn={unitsFailed ? undefined : () => scrollTo(weighInY.current)}
        unitsFailed={unitsFailed}
      />
      <WeightChartCard hasWeighIns={history === "error" || history.some((row) => row.weight_kg !== null)} initialPoints={chart} now={now} units={units} />
      {shownCheckIn ? (
        <View onLayout={(event) => { checkInY.current = event.nativeEvent.layout.y; }}>
          <CheckInCard checkIn={shownCheckIn} onSaved={() => setKeepCheckIn(true)} units={units} />
        </View>
      ) : null}
      {checkIn === "error" ? <FailedBlock title="Target check-in" what="Your check-in" /> : null}

      <GroupTitle>Weight</GroupTitle>
      {/* A number typed in the wrong unit would be saved wrong, so without the units there is no form. */}
      {unitsFailed ? <FailedBlock title="Add a weigh-in" what="Your units" /> : (
        <View onLayout={(event) => { weighInY.current = event.nativeEvent.layout.y; }}>
          <WeighInForm preferredUnits={units} />
        </View>
      )}
      {history === "error" ? <FailedBlock title="Latest weight" what="Your latest weight" /> : <LatestWeightTile history={history} now={now} units={units} />}
      {trend === "error" ? <FailedBlock title="Weight trend" what="Your weight trend" /> : (
        <Card style={{ gap: 4 }}>
          <Txt tone="muted" variant="small">Weight trend</Txt>
          <Txt variant="metric">{trend.status === "ok" ? formatWeightKg(trend.average_kg, units) : "—"}</Txt>
          <Txt tone="muted" variant="small">{trend.status === "ok" ? `Average of ${trend.count} weigh-ins in the last ${calculationConfig.progress.trend_window_days} days` : "Not enough data yet"}</Txt>
        </Card>
      )}
      {history === "error" ? <FailedBlock title="History" what="Your weigh-ins" /> : <WeighInHistory history={history} units={units} />}
      {kcalDays === "error" ? <FailedBlock title="Calories, last 7 days" what="Your meals" /> : <KcalStrip days={kcalDays} targetKcal={targetKcal} />}

      <GroupTitle>Training</GroupTitle>
      {weeks === "error" ? <FailedBlock title="Workouts" what="Your workouts" /> : (
        <>
          <WorkoutBars weeks={weeks} />
          <WorkoutsRingTile plannedDays={plannedDays} week={weeks[0]} />
        </>
      )}
      {strength === "error" ? <FailedBlock title="Strength" what="Your strength list" /> : <StrengthCard strength={strength} units={units} />}

      <GroupTitle>Activity</GroupTitle>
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
    </Screen>
  );
}

function GroupTitle({ children }: { children: string }) {
  return <Txt style={{ marginTop: 12 }} variant="h1">{children}</Txt>;
}
