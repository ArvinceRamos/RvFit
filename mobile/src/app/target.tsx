import { router } from "expo-router";
import { useRef } from "react";
import { View, type ScrollView } from "react-native";
import { loadCheckInData } from "@/lib/check-in-data";
import { loadTargetForm } from "@/lib/target-data";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { TextLink, Txt } from "~/components/ui";
import { CheckInCard } from "~/features/check-in-card";
import { ProfileForm } from "~/features/profile-form";
import { clockNow } from "~/lib/clock";
import { keys } from "~/lib/query";
import { sharedClient } from "~/lib/supabase";
import { useScreenData } from "~/lib/use-screen-data";

async function load() {
  const { now, today } = clockNow();
  const [form, checkIn] = await Promise.all([loadTargetForm(sharedClient), loadCheckInData(sharedClient, now, today)]);
  if (form === "error" || checkIn === "error") return { ok: false as const, error: "Your target could not be loaded. Please try again." };
  return { ok: true as const, form, checkIn };
}

// Change target (web: /profile/target): the target check-in, then the form that recalculates the target.
export default function ChangeTarget() {
  const scrollRef = useRef<ScrollView>(null);
  const formY = useRef(0);
  const screen = useScreenData([...keys.profile, "target"], load);
  if (screen.loading) return <LoadingView label="Loading your target…" />;
  if (!screen.data) return <ErrorView message={screen.error ?? "Your target could not be loaded."} offline={screen.offline} onRetry={screen.retry} />;
  const { form, checkIn } = screen.data;

  return (
    <Screen onRefresh={screen.refresh} refreshing={screen.refreshing} scrollRef={scrollRef}>
      {!form ? (
        // The profile and its age confirmation are created when the first target is saved.
        <Txt tone="muted" variant="small">You do not have a saved target yet. <TextLink onPress={() => router.push("/start")}>Set up a target</TextLink>, then press Save to my account.</Txt>
      ) : (
        <>
          {checkIn ? (
            <View onLayout={(event) => (formY.current = event.nativeEvent.layout.y + event.nativeEvent.layout.height)}>
              <CheckInCard checkIn={checkIn.checkIn} onEditTarget={() => scrollRef.current?.scrollTo({ y: formY.current, animated: true })} units={form.profile.units} />
            </View>
          ) : null}
          <ProfileForm current={form.current} latestWeightKg={form.latestWeightKg} profile={form.profile} scrollRef={scrollRef} />
        </>
      )}
    </Screen>
  );
}
