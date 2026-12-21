import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View, type ScrollView } from "react-native";
import {
  calculateDefaultMacros,
  calculateTarget,
  convertAndValidateInputs,
  lossBlocked,
  type GoalInput,
  type PaceInput,
} from "@/lib/calc/calculate";
import type { ActivityLevel, FormulaBranch } from "@/lib/calc/config";
import { missingTargetFields } from "@/lib/target-fields";
import { Screen } from "~/components/screen";
import { ActivityPicker, GoalPicker, PacePicker, SexPicker, UnitsPicker, useMissingFields, type Units } from "~/components/target-fields";
import { Button, FormError, NumberField, Row, Stack, Txt } from "~/components/ui";
import { getDraft, saveDraft, useGuestDraft } from "~/lib/guest-draft-store";

// The guest calculator (web: GuestFlow "calculate"). Answers are kept in the draft as they are typed,
// so leaving and coming back keeps them.
export default function Calculate() {
  const draft = useGuestDraft();
  const saved = draft.setup_inputs?.calculate;
  const [units, setUnits] = useState<Units>(saved?.units ?? draft.profile?.preferred_units ?? "metric");
  const [age, setAge] = useState(saved?.age ?? draft.profile?.age_years?.toString() ?? "");
  const [height, setHeight] = useState(saved?.height ?? draft.profile?.height_cm?.toString() ?? "");
  const [feet, setFeet] = useState(saved?.feet ?? "");
  const [inches, setInches] = useState(saved?.inches ?? "");
  const [weight, setWeight] = useState(saved?.weight ?? draft.profile?.weight_kg?.toString() ?? "");
  const [sex, setSex] = useState<FormulaBranch | "">(saved?.sex ?? draft.profile?.sex_formula_branch ?? "");
  const [activity, setActivity] = useState<ActivityLevel | "">(saved?.activity ?? draft.profile?.activity_level ?? "");
  const [chosenGoal, setGoal] = useState<GoalInput | "">(saved?.goal ?? "");
  const [pace, setPace] = useState<PaceInput | "">(saved?.pace ?? "");
  const [error, setError] = useState<string>();

  useEffect(() => {
    saveDraft((current) => ({
      ...current,
      setup_inputs: { ...current.setup_inputs, calculate: { age, height, feet, inches, weight, sex, activity, goal: chosenGoal, pace, units } },
    }));
  }, [activity, age, chosenGoal, feet, height, inches, pace, sex, units, weight]);

  const heightInput = units === "metric" ? { unit: "cm" as const, value: Number(height) } : { unit: "ft-in" as const, feet: Number(feet), inches: Number(inches) };
  const weightInput = units === "metric" ? { unit: "kg" as const, value: Number(weight) } : { unit: "lb" as const, value: Number(weight) };
  // Under the BMI guard, Lose weight is hidden and a saved "lose" choice falls back to Maintain.
  const noLoss = lossBlocked(heightInput, weightInput);
  const goal = noLoss && chosenGoal === "lose" ? "maintain" : chosenGoal;

  const scrollRef = useRef<ScrollView>(null);
  const missing = missingTargetFields({ method: "calculated", units, age, height, feet, inches, weight, sex, activity, goal, pace, targetKcal: "" });
  const { errors, place, complete } = useMissingFields(missing, scrollRef);

  function submit() {
    setError(undefined);
    // complete() already covers these choices; the second check is for the types below.
    if (!complete() || !sex || !activity || !goal) return;
    if (!getDraft().adult_confirmed_at) {
      setError("Confirm that you are 18 or older before calculating a target.");
      return;
    }
    const numericAge = Number(age);
    const target = calculateTarget({ age_years: numericAge, height: heightInput, weight: weightInput, sex, activity_level: activity, goal, pace: goal === "maintain" || !pace ? undefined : pace });
    if (!target.ok) return setError(target.error);
    const validated = convertAndValidateInputs({ age_years: numericAge, height: heightInput, weight: weightInput });
    if (!validated.ok) return setError(validated.error);
    const macros = calculateDefaultMacros(target.data.target_kcal, validated.data.weight_kg, validated.data.height_cm);
    if (!macros.ok) return setError(macros.error);
    setError(undefined);
    saveDraft((current) => ({
      ...current,
      profile: { age_years: numericAge, height_cm: validated.data.height_cm, weight_kg: validated.data.weight_kg, sex_formula_branch: sex, activity_level: activity, preferred_units: units },
      initial_body_log: { weight_kg: validated.data.weight_kg },
      target: {
        source: "calculated",
        target_kcal: target.data.target_kcal,
        goal,
        pace: goal === "maintain" || !pace ? null : pace,
        formula_branch: target.data.formula_branch,
        floor_applied: target.data.floor_applied,
        floor_explanation: target.data.floor_explanation,
        maintenance_kcal: target.data.maintenance_kcal,
        config_version: target.data.config_version,
        macros: macros.data,
      },
    }));
    router.push("/results");
  }

  return (
    <Screen footer={<Stack gap={10}><FormError message={error ?? (Object.keys(errors).length > 0 ? "Fill in the marked fields." : undefined)} /><Button full onPress={submit}>See my estimate</Button></Stack>} scrollRef={scrollRef}>
      <Txt tone="muted">Use your current details for a starting estimate.</Txt>
      <View onLayout={place("age")}><NumberField decimal={false} error={errors.age} label="Age" onChangeText={setAge} returnKeyType="done" value={age} /></View>
      <UnitsPicker onChange={setUnits} value={units} />
      <View onLayout={place("height", "feet", "inches")}>
        {units === "metric" ? (
          <NumberField error={errors.height} label="Height (cm)" onChangeText={setHeight} value={height} />
        ) : (
          <Row align="flex-start">
            <NumberField decimal={false} error={errors.feet} label="Height (ft)" onChangeText={setFeet} style={{ flex: 1 }} value={feet} />
            <NumberField error={errors.inches} label="Height (in)" onChangeText={setInches} style={{ flex: 1 }} value={inches} />
          </Row>
        )}
      </View>
      <View onLayout={place("weight")}><NumberField error={errors.weight} label={`Current weight (${units === "metric" ? "kg" : "lb"})`} onChangeText={setWeight} value={weight} /></View>
      <View onLayout={place("sex")}><SexPicker error={errors.sex} onChange={setSex} value={sex} /></View>
      <View onLayout={place("activity")}><ActivityPicker error={errors.activity} onChange={setActivity} value={activity} /></View>
      <View onLayout={place("goal")}><GoalPicker error={errors.goal} noLoss={noLoss} onChange={setGoal} value={goal} /></View>
      {goal && goal !== "maintain" ? <View onLayout={place("pace")}><PacePicker error={errors.pace} goal={goal} onChange={setPace} value={pace} /></View> : null}
    </Screen>
  );
}
