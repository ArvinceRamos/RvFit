import { router } from "expo-router";
import { Pressable, View } from "react-native";
import type { WeekStrip as WeekStripData } from "@/lib/rewards";
import { Row, Tile, Txt } from "~/components/ui";
import { useTheme } from "~/theme/theme";

// Monday to Sunday in Today's title row (web: WeekStrip): a filled circle is a day with food logged, a dot is a workout,
// a ring is today. A missed day and a later day look the same, on purpose. The line under it opens Week.
export function WeekStrip({ days, daysText, workoutsText }: WeekStripData) {
  const { colors } = useTheme();
  const text = [daysText, workoutsText].filter(Boolean).join(" · ");
  return (
    <View style={{ alignItems: "flex-end" }}>
      <Row gap={4}>
        {days.map((day) => (
          <View accessibilityLabel={day.words} accessible key={day.date} style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: day.food ? colors.accentSoft : colors.line, backgroundColor: day.food ? colors.accentSoft : "transparent", alignItems: "center", justifyContent: "center" }}>
            {day.isToday ? <View style={{ position: "absolute", top: -4, left: -4, right: -4, bottom: -4, borderRadius: 18, borderWidth: 2, borderColor: colors.selectedEdge }} /> : null}
            <Txt style={{ color: day.food ? colors.onAccent : colors.muted, marginTop: day.workout ? -6 : 0 }} variant="xs" weight="semibold">{day.letter}</Txt>
            {day.workout ? <View style={{ position: "absolute", bottom: 3, width: 6, height: 6, borderRadius: 3, backgroundColor: day.food ? colors.onAccent : colors.accentText }} /> : null}
          </View>
        ))}
      </Row>
      {/* The tap area reaches up over the circles, so the row stays as low as the title beside it. */}
      <Pressable accessibilityLabel={text ? `This week: ${text}` : "This week"} accessibilityRole="link" hitSlop={{ top: 32, bottom: 8, left: 40 }} onPress={() => router.push("/week")} style={{ marginTop: 4 }}>
        <Txt tone="muted" variant="small">{text || "This week"}</Txt>
      </Pressable>
    </View>
  );
}

// Last week in one line, on Monday until something is logged (isRecapTime in src/lib/rewards.ts).
export function WeekRecap({ text }: { text: string }) {
  return <Tile><Txt><Txt weight="semibold">Last week</Txt> <Txt tone="muted">{text}</Txt></Txt></Tile>;
}
