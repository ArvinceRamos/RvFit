import { router } from "expo-router";
import { useState } from "react";
import { UNDERWEIGHT_LOSS_MESSAGE } from "@/lib/calc/calculate";
import { calculationConfig } from "@/lib/calc/config";
import { adjustReason, atFloorMessage, editTargetWords, logFirstMessage, type CheckIn } from "@/lib/check-in";
import { formatKcal, formatWeeklyRate } from "@/lib/remaining-format";
import type { PreferredUnits } from "@/lib/weigh-in";
import { Alert, Button, Card, FormError, Stack, TextLink, Tile, Txt } from "~/components/ui";
import { useAction } from "~/lib/actions";
import { acceptCheckIn } from "~/services/profile";

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

// Target check-in on Progress and Change target (web: src/components/check-in-card.tsx). It only suggests:
// a new target is saved only when the user presses "Use … kcal", keeping the goal, pace and macro split.
// onEditTarget: on Change target the form is on the same screen, below the card, so the links scroll to it and say "below".
export function CheckInCard({ checkIn, units, onSaved, onEditTarget }: { checkIn: CheckIn; units: PreferredUnits; onSaved?: () => void; onEditTarget?: () => void }) {
  const formBelow = onEditTarget !== undefined;
  const editTarget = onEditTarget ?? (() => router.push("/target"));
  const [savedKcal, setSavedKcal] = useState<number>();
  // The card is kept on screen before the reload, which would otherwise hide it (the new target has no check-in yet).
  const accept = useAction(acceptCheckIn, "Your target could not be saved. Please try again.", (result) => {
    if ("kcal" in result) {
      setSavedKcal(result.kcal);
      onSaved?.();
    }
  });
  if (checkIn.status === "no_goal" && savedKcal === undefined) return null;
  const { window_days, settle_days, min_weigh_in_days, min_span_days } = calculationConfig.check_in;

  async function use(kcal: number) {
    await accept.run(kcal);
  }

  const weighInLink = <TextLink onPress={() => router.push("/progress")}>Log a weigh-in</TextLink>;
  let body: React.ReactNode = null;
  if (savedKcal !== undefined) {
    body = (
      <Alert tone="success">
        {`New target saved: ${formatKcal(savedKcal)} a day. Your goal, pace and macro split stay the same. The next check-in starts from today, so give it about ${settle_days + min_span_days} days of weigh-ins.`}
      </Alert>
    );
  } else if (checkIn.status === "not_enough_data") {
    body = (
      <Txt tone="muted" variant="small">
        {`It needs weigh-ins on at least ${min_weigh_in_days} different days in the last ${window_days} days, spread over at least ${min_span_days} days. The first ${settle_days} days after a new target are skipped, because they are the noisiest. `}
        {checkIn.availableFrom
          ? `The earliest check-in is ${dateFormat.format(new Date(checkIn.availableFrom))}. `
          : `So far you have ${checkIn.weighInDays} ${checkIn.weighInDays === 1 ? "day" : "days"} with a weigh-in, over ${checkIn.spanDays} ${checkIn.spanDays === 1 ? "day" : "days"}. `}
        {weighInLink}
      </Txt>
    );
  } else if (checkIn.status !== "no_goal") {
    const trend = (
      <Txt tone="muted" variant="small">
        {`Over your last ${checkIn.windowDays} days, your weight trend is about `}
        <Txt weight="semibold">{formatWeeklyRate(checkIn.observedKgPerWeek, units)}</Txt>
        {`. Your ${checkIn.expectedKgPerWeek === 0 ? "goal" : "pace"} aims for about `}
        <Txt weight="semibold">{formatWeeklyRate(checkIn.expectedKgPerWeek, units)}</Txt>.
      </Txt>
    );
    if (checkIn.status === "on_track") {
      body = <>{trend}<Alert tone="success">That is close to your plan. No change needed. Keep going.</Alert></>;
    } else if (checkIn.status === "holding") {
      body = (
        <>
          {trend}
          <Alert tone="warn">Holding: not enough data to tell yet. Your weigh-ins move around more than the gap from your plan, so RvFit is not suggesting a change. Keep your target and keep weighing in; more weigh-ins make the trend clearer.</Alert>
        </>
      );
    } else if (checkIn.status === "underweight") {
      body = (
        <>
          {trend}
          <Alert tone="warn">{UNDERWEIGHT_LOSS_MESSAGE}</Alert>
          <Txt tone="muted" variant="small"><TextLink onPress={editTarget}>{editTargetWords("goal", formBelow)}</TextLink></Txt>
        </>
      );
    } else if (checkIn.status === "log_first") {
      body = (
        <>
          {trend}
          <Alert tone="warn">{logFirstMessage(checkIn.loggedDays)}</Alert>
          <Txt tone="muted" variant="small"><TextLink onPress={() => router.push("/meal/new")}>Add a meal</TextLink></Txt>
        </>
      );
    } else if (checkIn.status === "at_floor") {
      body = (
        <>
          {trend}
          <Alert tone="warn">{atFloorMessage(checkIn.floorKcal)}</Alert>
        </>
      );
    } else {
      const suggested = checkIn.suggestedKcal;
      body = (
        <>
          {trend}
          <Tile style={{ gap: 8, padding: 16 }}>
            <Txt weight="semibold">{`Suggestion: go from ${formatKcal(suggested - checkIn.changeKcal)} to ${formatKcal(suggested)} a day`}</Txt>
            <Txt tone="muted" variant="small">
              {adjustReason(checkIn)} Daily weight swings with water and food, so give any change 2–3 weeks before judging it.
            </Txt>
            <Button loading={accept.pending} loadingText="Saving…" onPress={() => use(suggested)} size="sm" variant={formBelow ? "primary" : "secondary"}>{`Use ${formatKcal(suggested)}`}</Button>
            <Txt tone="muted" variant="small">Saves a new target. Your goal, pace and macro split stay the same.</Txt>
            <FormError message={accept.error} />
            <Txt tone="muted" variant="small">
              Prefer another number? <TextLink onPress={editTarget}>{editTargetWords("target", formBelow)}</TextLink>.
            </Txt>
          </Tile>
        </>
      );
    }
  }

  return (
    <Card>
      <Stack gap={12}>
        <Txt variant="section">Target check-in</Txt>
        <Txt tone="muted" variant="small">Every few weeks, RvFit compares your weight trend with the pace you chose and may suggest a small calorie change.</Txt>
        {body}
      </Stack>
    </Card>
  );
}
