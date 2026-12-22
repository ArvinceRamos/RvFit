import { router } from "expo-router";
import { useState } from "react";
import {
  equipmentLabels,
  equipmentOptions,
  experienceLabels,
  experiences,
  trainingDayOptions,
  trainingPlanData,
  type Experience,
  type TrainingPlanValues,
} from "@/lib/preferences";
import { ErrorView, LoadingView, Screen } from "~/components/screen";
import { Alert, Button, Card, Chip, Choice, Row, Segmented, Stack, TextLink, Txt } from "~/components/ui";
import { useAction } from "~/lib/actions";
import { keys } from "~/lib/query";
import { supabase } from "~/lib/supabase";
import { useScreenData } from "~/lib/use-screen-data";
import { saveTrainingPlan } from "~/services/profile";

const savedMessage = "Training plan saved.";

async function load() {
  const data = trainingPlanData(await supabase.from("user_preferences").select("experience, equipment, training_days").maybeSingle());
  if (!data) return { ok: false as const, error: "Your training plan could not be loaded. Nothing was changed. Please try again." };
  return { ok: true as const, ...data };
}

// Training plan (web: /workouts/plan): experience, equipment and training days.
export default function TrainingPlan() {
  // Read again on each visit, as on Food settings: the form starts from the first data it gets.
  const [visit] = useState(() => Date.now());
  const screen = useScreenData([...keys.preferences, "training", visit], load);
  if (screen.loading) return <LoadingView label="Loading training plan…" />;
  if (!screen.data) return <ErrorView message={screen.error ?? "Your training plan could not be loaded."} offline={screen.offline} onRetry={screen.retry} />;
  return <TrainingPlanForm initial={screen.data.initial} isSaved={screen.data.isSaved} />;
}

function TrainingPlanForm({ initial, isSaved }: { initial: TrainingPlanValues; isSaved: boolean }) {
  const [values, setValues] = useState<TrainingPlanValues>(initial);
  const [message, setMessage] = useState<string>();
  const save = useAction(saveTrainingPlan, "Your training plan could not be saved. Please try again.");
  const dayOptions = trainingDayOptions(values.experience);

  function update(changes: Partial<TrainingPlanValues>) {
    setValues((current) => ({ ...current, ...changes }));
    setMessage(undefined);
  }

  function changeExperience(experience: Experience) {
    update({ experience, trainingDays: Math.min(values.trainingDays, Math.max(...trainingDayOptions(experience))) });
  }

  async function submit() {
    setMessage(undefined);
    const result = await save.run(values);
    // The first plan is a setup step, and Today shows the next one.
    if (result.ok && !isSaved) return router.navigate("/today");
    setMessage(result.ok ? savedMessage : result.error);
  }

  const footer = (
    <Stack gap={8}>
      {!isSaved && !message ? <Txt tone="warn">Not saved yet. These are suggested starting choices. Check them and press Save to unlock your workout plan.</Txt> : null}
      {message === savedMessage ? (
        <Alert tone="success"><Txt>{savedMessage} <TextLink onPress={() => router.navigate("/train")}>See your workout plan</TextLink></Txt></Alert>
      ) : message ? (
        <Alert tone="danger">{message}</Alert>
      ) : null}
      <Button full loading={save.pending} loadingText="Saving…" onPress={submit}>Save training plan</Button>
    </Stack>
  );

  return (
    <Screen footer={footer}>
      <Card>
        <Stack gap={16}>
          <Stack gap={8}>
            <Txt variant="label">Experience</Txt>
            <Segmented label="Experience" onChange={changeExperience} options={experiences.map((value) => ({ value, label: experienceLabels[value] }))} value={values.experience} />
          </Stack>
          <Stack gap={8}>
            <Txt variant="label">Equipment</Txt>
            {equipmentOptions.map((equipment) => (
              <Choice
                detail={equipment === "bodyweight" ? "Needs a pull-up bar and a sturdy chair or table." : equipment === "dumbbell_only" ? "Needs dumbbells, a pull-up bar, and a sturdy chair or table." : undefined}
                key={equipment}
                onPress={() => update({ equipment })}
                selected={values.equipment === equipment}
                title={equipmentLabels[equipment]}
              />
            ))}
          </Stack>
          <Stack gap={8}>
            <Txt variant="label">Training days per week</Txt>
            <Row gap={8} wrap>
              {dayOptions.map((days) => <Chip key={days} label={String(days)} onPress={() => update({ trainingDays: days })} selected={values.trainingDays === days} />)}
            </Row>
            {values.experience === "beginner" && values.trainingDays >= 5 ? <Txt tone="danger">Risk: a beginner on 5–6 days a week has little recovery time.</Txt> : null}
          </Stack>
        </Stack>
      </Card>
    </Screen>
  );
}
