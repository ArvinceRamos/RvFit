import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, View } from "react-native";
import { formatLongDay } from "@/lib/calendar-date";
import { loadFinish } from "@/lib/finish-data";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { Button, Card, Row, Stack, Txt } from "~/components/ui";
import { clockNow } from "~/lib/clock";
import { sharedClient } from "~/lib/supabase";
import { useScreenData } from "~/lib/use-screen-data";
import { useTheme } from "~/theme/theme";
import { fonts } from "~/theme/tokens";

// One mark for each set, close together for one exercise. They light up in the order the sets were done, once, in under
// a second. With reduced motion they are lit from the start. A picture of the number above, so a screen reader skips them.
function SetMarks({ groups, count }: { groups: number[]; count: number }) {
  const { colors } = useTheme();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then((reduced) => {
      if (!active) return;
      if (reduced) progress.setValue(1);
      else Animated.timing(progress, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }).start();
    });
    return () => {
      active = false;
    };
  }, [progress]);

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 8 }}>
      {groups.map((sets, group) => {
        const before = groups.slice(0, group).reduce((sum, value) => sum + value, 0);
        return (
          <Row gap={4} key={group}>
            {Array.from({ length: sets }, (_, index) => {
              const start = ((before + index) / count) * 0.65;
              const lit = progress.interpolate({ inputRange: [start, start + 0.35], outputRange: [0, 1], extrapolate: "clamp" });
              return (
                <View key={index} style={{ width: 12, height: 32, borderRadius: 4, backgroundColor: colors.track, overflow: "hidden" }}>
                  <Animated.View style={{ flex: 1, backgroundColor: colors.accent, opacity: lit }} />
                </View>
              );
            })}
          </Row>
        );
      })}
    </View>
  );
}

// The screen after a new workout is saved (web: FinishView): the app's one big rewarding moment. What was done comes
// first, then what went up. What did not go up is never mentioned. One button leads on.
export default function WorkoutDone() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const logId = typeof id === "string" ? id : "";
  const { today } = clockNow();
  const { colors } = useTheme();
  const screen = useScreenData(["workout-finish", logId, today], () => loadFinish(sharedClient, logId, today));
  const loaded = !!screen.data;
  useEffect(() => {
    if (loaded) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [loaded]);

  if (screen.loading) return <LoadingView label="Loading your workout…" />;
  if (!screen.data) return <ErrorView message={screen.error ?? "This workout could not be loaded."} offline={screen.offline} onRetry={screen.retry} />;
  const { dayName, performedOn, groups, setCount, detail, gains, done, first, week } = screen.data.finish;
  const rowStyle = (index: number) => ({ paddingVertical: 12, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line });

  return (
    <Screen contentStyle={{ gap: 24, paddingTop: 24 }} footer={<Button full onPress={() => router.dismissTo("/today")}>Back to Today</Button>} topInset>
      <Stack gap={8}>
        <Txt tone="muted" variant="small">{dayName} · {formatLongDay(performedOn)}</Txt>
        <Txt accessibilityRole="header" style={{ lineHeight: 60 }} variant="metricMain">
          Workout <Txt style={{ fontFamily: fonts.serifItalic, fontSize: 58, letterSpacing: -0.5 }} tone="accent">done.</Txt>
        </Txt>
      </Stack>
      <Stack gap={16}>
        <Row align="flex-end" gap={24} style={{ justifyContent: "space-between" }}>
          <Stack gap={4}>
            <Txt><Txt variant="metricMain">{setCount}</Txt><Txt variant="section">{"  "}{setCount === 1 ? "set" : "sets"}</Txt></Txt>
            <Txt tone="muted" variant="small">{detail}</Txt>
          </Stack>
          {week ? (
            <Stack gap={4}>
              <Txt variant="metric">{week.count}</Txt>
              <Txt tone="muted" variant="small">{week.words}</Txt>
            </Stack>
          ) : null}
        </Row>
        <SetMarks count={setCount} groups={groups} />
      </Stack>

      <Card>
        <Txt variant="section">{gains.length > 0 ? "Up since last time" : "What you did"}</Txt>
        {gains.length > 0
          ? gains.map((gain, index) => (
              <View key={gain.name} style={rowStyle(index)}>
                <Row gap={12} style={{ justifyContent: "space-between" }} wrap><Txt weight="semibold">{gain.name}</Txt><Txt tone="accent" weight="semibold">{gain.change}</Txt></Row>
                <Txt tone="muted" variant="small">{gain.detail}</Txt>
              </View>
            ))
          : done.map((exercise, index) => (
              <View key={exercise.name} style={rowStyle(index)}>
                <Row gap={12} style={{ justifyContent: "space-between" }} wrap><Txt weight="semibold">{exercise.name}</Txt><Txt tone="muted" variant="small">{exercise.sets}</Txt></Row>
                {exercise.best ? <Txt tone="muted" variant="small">Best set: {exercise.best}</Txt> : null}
              </View>
            ))}
        {first ? <Txt style={{ paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line }} tone="muted" variant="small">Next time, anything that goes up shows here.</Txt> : null}
      </Card>
    </Screen>
  );
}
