import { useRef, useState, type RefObject } from "react";
import type { LayoutChangeEvent, ScrollView } from "react-native";
import type { GoalInput, PaceInput } from "@/lib/calc/calculate";
import type { ActivityLevel, FormulaBranch } from "@/lib/calc/config";
import { activityOptions, goalOptions, paceOptions } from "@/lib/target-options";
import { UNDERWEIGHT_LOSS_MESSAGE } from "@/lib/calc/calculate";
import type { MissingFields, TargetField } from "@/lib/target-fields";
import { Alert, Choice, Row, Segmented, Stack, Txt } from "./ui";

// Choice groups shared by the guest calculator and Profile and targets, as on the web.

export type Units = "metric" | "imperial";

// Marks missing answers after a first try, and scrolls to the first one (web: src/components/missing-fields.tsx).
// Give each direct child of the Screen that holds fields onLayout={place("age", ...)}.
export function useMissingFields(missing: MissingFields, scrollRef?: RefObject<ScrollView | null>) {
  const [tried, setTried] = useState(false);
  const places = useRef<Partial<Record<TargetField, number>>>({});
  return {
    errors: tried ? missing : {},
    place: (...fields: TargetField[]) => (event: LayoutChangeEvent) => {
      for (const field of fields) places.current[field] = event.nativeEvent.layout.y;
    },
    /** True when nothing is missing. Otherwise the fields are marked. */
    complete(): boolean {
      const fields = Object.keys(missing) as TargetField[];
      if (fields.length === 0) return true;
      setTried(true);
      const first = Math.min(...fields.map((field) => places.current[field] ?? Infinity));
      // Just after the messages are drawn: they make the page longer, and the last group needs that room.
      if (Number.isFinite(first)) setTimeout(() => scrollRef?.current?.scrollTo({ y: Math.max(0, first - 16), animated: true }), 50);
      return false;
    },
  };
}

function PickerError({ message }: { message?: string }) {
  return message ? <Txt accessibilityRole="alert" tone="danger" variant="small" weight="semibold">{message}</Txt> : null;
}

export function UnitsPicker({ value, onChange }: { value: Units; onChange: (value: Units) => void }) {
  return (
    <Stack gap={8}>
      <Txt variant="label">Units</Txt>
      <Segmented label="Units" onChange={onChange} options={[{ value: "metric", label: "Metric" }, { value: "imperial", label: "Imperial" }]} value={value} />
    </Stack>
  );
}

export function SexPicker({ value, onChange, error }: { value: FormulaBranch | ""; onChange: (value: FormulaBranch) => void; error?: string }) {
  return (
    <Stack gap={8}>
      <Txt variant="label">Sex (used in the calorie formula): Male / Female</Txt>
      <Row gap={12}>
        {(["male", "female"] as FormulaBranch[]).map((option) => (
          <Choice key={option} onPress={() => onChange(option)} selected={value === option} style={{ flex: 1 }} title={option === "male" ? "Male" : "Female"} />
        ))}
      </Row>
      <PickerError message={error} />
    </Stack>
  );
}

export function ActivityPicker({ value, onChange, error }: { value: ActivityLevel | ""; onChange: (value: ActivityLevel) => void; error?: string }) {
  return (
    <Stack gap={8}>
      <Txt variant="label">Activity level</Txt>
      {activityOptions.map((option) => (
        <Choice detail={option.detail} key={option.value} onPress={() => onChange(option.value)} selected={value === option.value} title={option.title} />
      ))}
      <PickerError message={error} />
    </Stack>
  );
}

export function GoalPicker({ value, onChange, noLoss, error }: { value: GoalInput | ""; onChange: (value: GoalInput) => void; noLoss: boolean; error?: string }) {
  return (
    <Stack gap={8}>
      <Txt variant="label">Goal</Txt>
      {goalOptions
        .filter((option) => !noLoss || option.value !== "lose")
        .map((option) => (
          <Choice detail={option.detail} key={option.value} onPress={() => onChange(option.value)} selected={value === option.value} title={option.title} />
        ))}
      <PickerError message={error} />
      {noLoss ? <Alert tone="warn">{UNDERWEIGHT_LOSS_MESSAGE}</Alert> : null}
    </Stack>
  );
}

export function PacePicker({ goal, value, onChange, error }: { goal: "lose" | "gain"; value: PaceInput | ""; onChange: (value: PaceInput) => void; error?: string }) {
  return (
    <Stack gap={8}>
      <Txt variant="label">How fast?</Txt>
      {paceOptions[goal].map((option) => (
        <Choice detail={option.detail} key={option.value} onPress={() => onChange(option.value)} selected={value === option.value} title={option.title} />
      ))}
      <PickerError message={error} />
    </Stack>
  );
}
