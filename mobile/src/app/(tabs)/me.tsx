import { router, type Href } from "expo-router";
import { Fragment } from "react";
import { Pressable } from "react-native";
import { savedDisplayName } from "@/lib/display-name";
import { DISCLAIMER } from "@/lib/legal";
import { loadCurrentTarget, targetSourceLabel } from "@/lib/target-data";
import { goalPaceLabel } from "@/lib/target-options";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { Alert, Card, Divider, Stack, TextLink, Txt } from "~/components/ui";
import { AccountCard, AppearanceSetting, DeleteAccountSection, HelpLinks, LogoutButton } from "~/features/account-cards";
import { useUser } from "~/lib/auth";
import { keys } from "~/lib/query";
import { sharedClient } from "~/lib/supabase";
import { useScreenData } from "~/lib/use-screen-data";

const savedOn = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

const settingsLinks: { href: Href; title: string; detail: string }[] = [
  { href: "/target", title: "Change target", detail: "Your details, goal and calories" },
  { href: "/training-plan", title: "Training plan", detail: "Experience, equipment and days" },
  { href: "/food-settings", title: "Food settings", detail: "Allergies and foods to avoid" },
];

async function loadMe() {
  const target = await loadCurrentTarget(sharedClient);
  if (target === "error") return { ok: false as const, error: "Your target could not be loaded. Please try again." };
  return { ok: true as const, target };
}

// Me (web: /profile): the target at a glance, the three places to change things, then the account.
export default function Me() {
  const user = useUser();
  const screen = useScreenData([...keys.profile, "me"], loadMe);
  if (screen.loading) return <LoadingView label="Loading your profile…" />;
  if (!screen.data && screen.offline) return <ErrorView message="" offline onRetry={screen.retry} />;
  const target = screen.data?.target;
  const goalLabel = target ? goalPaceLabel(target.goal, target.pace) : null;
  // Without a first target there is nothing to change yet; after a failed read there may be.
  const links = settingsLinks.filter((link) => target !== null || link.href !== "/target");

  return (
    <Screen onRefresh={screen.refresh} refreshing={screen.refreshing} topInset>
      <Txt variant="title">Me</Txt>
      <Card>
        <Stack gap={6}>
          <Txt variant="section">Current target</Txt>
          {!screen.data ? (
            <Alert tone="danger">{screen.error ?? "Your target could not be loaded. Please try again."}</Alert>
          ) : !target ? (
            // The profile and its age confirmation are created when the first target is saved.
            <Txt tone="muted" variant="small">You do not have a saved target yet. <TextLink onPress={() => router.push("/start")}>Set up a target</TextLink>, then press Save to my account.</Txt>
          ) : (
            <>
              <Txt variant="metric">{target.kcal.toLocaleString("en-US")} kcal</Txt>
              {goalLabel ? <Txt variant="small" weight="semibold">Goal: {goalLabel}</Txt> : null}
              <Txt variant="small">
                {`Protein ${target.macros.protein_g} g · Carbs ${target.macros.carbs_g} g · Fat ${target.macros.fat_g} g · Fiber ${target.macros.fiber_g} g`}
              </Txt>
              <Txt tone="muted" variant="small">
                {`${targetSourceLabel(target)} · ${savedOn.format(new Date(target.created_at))}`}
              </Txt>
            </>
          )}
        </Stack>
      </Card>

      <Card style={{ paddingVertical: 4 }}>
        {links.map((link, index) => (
          <Fragment key={link.title}>
            {index > 0 ? <Divider /> : null}
            <Pressable accessibilityLabel={`${link.title}. ${link.detail}`} accessibilityRole="link" onPress={() => router.push(link.href)} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 }}>
              <Stack gap={0} style={{ flex: 1 }}>
                <Txt weight="semibold">{link.title}</Txt>
                <Txt tone="muted" variant="small">{link.detail}</Txt>
              </Stack>
              <Txt tone="muted">▸</Txt>
            </Pressable>
          </Fragment>
        ))}
      </Card>

      <AccountCard email={user.email ?? ""} name={savedDisplayName(user.user_metadata)}>
        <AppearanceSetting />
        <LogoutButton />
      </AccountCard>
      <DeleteAccountSection />
      <HelpLinks />
      <Txt center tone="muted" variant="xs">{DISCLAIMER}</Txt>
    </Screen>
  );
}
