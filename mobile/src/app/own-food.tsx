import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { loadOwnFood } from "@/lib/own-foods-service";
import { ErrorView, LoadingView } from "~/components/screen";
import { OwnFoodForm } from "~/features/own-food-form";
import { keys } from "~/lib/query";
import { sharedClient } from "~/lib/supabase";
import { useScreenData } from "~/lib/use-screen-data";

const back = (saved?: "food" | "deleted") => router.dismissTo({ pathname: "/foods", params: saved ? { saved } : {} });

// Add an own food, or with ?id= change one (web: /foods/new and /foods/[id]).
export default function OwnFood() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id ? <EditFood id={id} /> : <OwnFoodForm food={null} onCancel={() => back()} onSaved={() => back("food")} />;
}

async function load(id: string) {
  const food = await loadOwnFood(sharedClient, id);
  if (food === "error") return { ok: false as const, error: "This food could not be loaded. Please try again." };
  return food ? { ok: true as const, food } : { ok: false as const, error: "That food was not found." };
}

function EditFood({ id }: { id: string }) {
  // Read again on each visit: the form starts from the first data it gets, and the food may have changed on the website.
  const [visit] = useState(() => Date.now());
  const screen = useScreenData([...keys.foods, "own", id, visit], () => load(id));
  return (
    <>
      <Stack.Screen options={{ title: "Edit food" }} />
      {screen.loading ? (
        <LoadingView label="Loading food…" />
      ) : !screen.data ? (
        <ErrorView message={screen.error ?? "This food could not be loaded."} offline={screen.offline} onRetry={screen.retry} />
      ) : (
        <OwnFoodForm food={screen.data.food} onCancel={() => back()} onDeleted={() => back("deleted")} onSaved={() => back("food")} />
      )}
    </>
  );
}
