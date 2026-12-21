import { router } from "expo-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { View } from "react-native";
import type { CheckIn } from "@/lib/check-in";
import { nextStepFailed, nextSteps, shownStep } from "@/lib/next-step";
import { notNow, notNowSnapshot, subscribeNotNow } from "@/lib/not-now";
import { formatKcal } from "@/lib/remaining-format";
import { setupSteps, type SetupFlags } from "@/lib/setup-steps";
import { Icon } from "~/components/icon";
import { Alert, Button, Card, FormError, ProgressBar, Row, Stack, TextLink, Txt } from "~/components/ui";
import { FailedText } from "~/features/failed-block";
import { useAction } from "~/lib/actions";
import { clearDraft, storedDraft } from "~/lib/guest-draft-store";
import { refreshAll } from "~/lib/query";
import { toAppRoute } from "~/lib/routes";
import { saveGuestDraft } from "~/services/account";
import { acceptCheckIn } from "~/services/profile";
import { useTheme } from "~/theme/theme";

// Saves a finished guest target from this phone after sign-in, once (web: AccountDraftSave).
// It says nothing when there is nothing to save.
export function DraftSaver() {
  const sent = useRef(false);
  const [message, setMessage] = useState<{ text: string; tone: "success" | "info" | "danger"; profileLink?: boolean }>();

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    const draft = storedDraft();
    if (!draft) return;
    void saveGuestDraft(draft)
      .then(async (result) => {
        if (!result.ok) {
          setMessage({ text: result.error, tone: "danger" });
          return;
        }
        clearDraft();
        if (result.status === "saved") {
          setMessage({ text: "Your targets are saved to your account.", tone: "success" });
          await refreshAll();
        } else if (result.status === "saved_target_exists") {
          setMessage({ text: "Your account already had saved targets, so the numbers from this phone were not saved. To change your target, go to", tone: "info", profileLink: true });
        }
      })
      .catch(() => setMessage({ text: "Your targets could not be saved right now. They are still on this phone, so pull down to refresh and try again.", tone: "danger" }));
  }, []);

  if (!message) return null;
  return (
    <Alert tone={message.tone === "info" ? "warn" : message.tone}>
      <Txt tone={message.tone === "danger" ? "danger" : message.tone === "info" ? "warn" : "ink"} variant="small">
        {message.text}
        {message.profileLink ? <> <TextLink onPress={() => router.push("/me")}>Me</TextLink>.</> : null}
      </Txt>
    </Alert>
  );
}

// The whole of Today on a first visit (web: src/components/setup-card.tsx). Only the next step has a button.
export function SetupCard({ flags }: { flags: SetupFlags }) {
  const { colors } = useTheme();
  const steps = setupSteps(flags);
  const doneCount = steps.filter((step) => step.done).length;
  const next = steps.find((step) => !step.done);

  return (
    <Card>
      <Stack gap={12}>
        <Row style={{ justifyContent: "space-between", alignItems: "baseline" }}>
          <Txt variant="section">Get set up</Txt>
          <Txt tone="muted" variant="small">{doneCount} of {steps.length} done</Txt>
        </Row>
        <ProgressBar height={6} value={doneCount / steps.length} />
        {steps.map((step, index) => (
          <View
            key={step.key}
            style={{ borderRadius: 12, borderWidth: 1, borderColor: step === next ? colors.selectedEdge : colors.line, backgroundColor: step === next ? colors.selected : "transparent", padding: 12, gap: 6 }}
          >
            <Row gap={8}>
              <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: step.done ? colors.accent : "transparent", borderWidth: step.done ? 0 : 1, borderColor: colors.edge }}>
                {step.done ? <Icon color={colors.onAccent} name="check" size={12} strokeWidth={3} /> : <Txt tone="muted" variant="xs">{index + 1}</Txt>}
              </View>
              <Txt accessibilityLabel={`${step.title} ${step.done ? "(done)" : "(not done yet)"}`} accessibilityRole="text" style={step.done ? { textDecorationLine: "line-through" } : undefined} tone={step.done ? "muted" : "ink"} variant="label">
                {step.title}
              </Txt>
            </Row>
            {!step.done ? <Txt tone="muted" variant="small">{step.detail}</Txt> : null}
            {step === next ? <Button onPress={() => router.push(toAppRoute(step.href))}>{step.action}</Button> : null}
          </View>
        ))}
      </Stack>
    </Card>
  );
}

// Today's next-step slot: one setup step or one check-in message, or nothing (web: src/components/next-step-card.tsx).
// A target changes only on Yes.
export function NextStepCard({ setup, checkIn }: { setup: SetupFlags; checkIn: CheckIn | null | "error" }) {
  const hidden = useSyncExternalStore(subscribeNotNow, notNowSnapshot, notNowSnapshot);
  // Kept after the save, so the confirmation stays while Today loads the new target.
  const [savedKcal, setSavedKcal] = useState<number>();
  const accept = useAction(acceptCheckIn, "Your target could not be saved. Please try again.", (result) => {
    if ("kcal" in result) setSavedKcal(result.kcal);
  });
  const next = shownStep(nextSteps(setup, checkIn), hidden.split(" "));
  if (!next && !nextStepFailed(setup, checkIn) && savedKcal === undefined) return null;

  let body: React.ReactNode = null;
  if (savedKcal !== undefined) {
    body = <Alert tone="success">{`New target saved: ${formatKcal(savedKcal)} a day.`}</Alert>;
  } else if (next) {
    body = (
      <>
        {next.kind === "setup" ? (
          <Stack gap={4}>
            <Txt weight="semibold">{next.step.title}</Txt>
            <Txt tone="muted" variant="small">{next.step.detail}</Txt>
          </Stack>
        ) : (
          <Txt>{next.message}</Txt>
        )}
        <Row gap={8} wrap>
          {next.kind === "setup" ? <Button onPress={() => router.push(toAppRoute(next.step.href))} variant="secondary">{next.step.action}</Button> : null}
          {next.kind === "try" ? (
            <Button loading={accept.pending} loadingText="Saving…" onPress={() => void accept.run(next.suggestedKcal)} variant="secondary">Yes</Button>
          ) : null}
          <Button disabled={accept.pending} onPress={() => notNow(next.key)} variant="ghost">Not now</Button>
          {next.kind !== "setup" ? <TextLink onPress={() => router.push("/progress")}>See why</TextLink> : null}
        </Row>
        <FormError message={accept.error} />
      </>
    );
  } else {
    body = <FailedText what="Your next step" />;
  }

  return (
    <Card>
      <Stack gap={12}>
        <Txt variant="section">Next step</Txt>
        {body}
      </Stack>
    </Card>
  );
}
