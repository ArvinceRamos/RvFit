"use client";

import { useState } from "react";
import { saveWeighInAction } from "@/app/account/actions";
import { notSent } from "@/lib/not-sent";
import type { PreferredUnits, WeighInFields } from "@/lib/weigh-in";

const emptyFields: WeighInFields = { weight: "", waist: "", chest: "", hips: "" };

export function WeighInForm({ preferredUnits, onSaved }: { preferredUnits: PreferredUnits; onSaved?: () => void }) {
  const [fields, setFields] = useState<WeighInFields>(emptyFields);
  const [message, setMessage] = useState<string>();
  const [saving, setSaving] = useState(false);
  const weightUnit = preferredUnits === "metric" ? "kg" : "lb";
  const measurementUnit = preferredUnits === "metric" ? "cm" : "in";

  function updateField(name: keyof WeighInFields, value: string) {
    setFields((current) => ({ ...current, [name]: value }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage(undefined);
    const result = await saveWeighInAction(fields, preferredUnits).catch(notSent);
    setSaving(false);
    if (!result.ok) {
      setMessage(result.error);
      return;
    }
    setFields(emptyFields);
    setMessage("Weigh-in saved.");
    onSaved?.();
  }

  return (
    <section className="card h-full scroll-mt-24" id="weigh-in">
      <h3 className="section-title">Add a weigh-in</h3>
      <form className="mt-4 grid gap-4" onSubmit={submit}>
        <Field label={`Weight (${weightUnit})`} name="weight" required value={fields.weight} onChange={updateField} />
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            Body measurements (optional)
            <span aria-hidden className="text-muted transition-transform group-open:rotate-90">▸</span>
          </summary>
          <div className="mt-1 grid grid-cols-3 gap-3">
            <Field label={`Waist (${measurementUnit})`} name="waist" value={fields.waist} onChange={updateField} />
            <Field label={`Chest (${measurementUnit})`} name="chest" value={fields.chest} onChange={updateField} />
            <Field label={`Hips (${measurementUnit})`} name="hips" value={fields.hips} onChange={updateField} />
          </div>
        </details>
        <div aria-live="polite">{message && <p className={message === "Weigh-in saved." ? "alert-success" : "alert-danger"}>{message}</p>}</div>
        <button className="btn-primary w-fit disabled:cursor-not-allowed disabled:opacity-60" disabled={saving} type="submit">
          {saving ? "Saving…" : "Save weigh-in"}
        </button>
      </form>
    </section>
  );
}

function Field({ label, name, value, onChange, required = false }: {
  label: string;
  name: keyof WeighInFields;
  value: string;
  onChange: (name: keyof WeighInFields, value: string) => void;
  required?: boolean;
}) {
  return <label className="grid min-w-0 gap-1 text-sm font-semibold">{label}<input className="field w-full min-w-0" inputMode="decimal" name={name} onChange={(event) => onChange(name, event.target.value)} required={required} type="text" value={value} /></label>;
}
