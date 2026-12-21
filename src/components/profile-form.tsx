"use client";

import { useEffect, useId, useRef, useState } from "react";
import { saveProfileAndTargetAction } from "@/app/profile/actions";
import { checkMacroMismatch, UNDERWEIGHT_LOSS_MESSAGE, validateMacroEdit, type DefaultMacros } from "@/lib/calc/calculate";
import { calculationConfig, type ActivityLevel, type FormulaBranch } from "@/lib/calc/config";
import { notSent } from "@/lib/not-sent";
import { computeProfileTarget, heightFields, profileLossBlocked, weightField, type ComputedTarget, type ProfileFormInput } from "@/lib/profile-save";
import { missingTargetFields } from "@/lib/target-fields";
import { activityOptions, goalOptions, goalPaceLabel, paceOptions } from "@/lib/target-options";
import type { PreferredUnits } from "@/lib/weigh-in";
import { FieldError, groupError, useMissingFields } from "./missing-fields";

export type SavedProfile = {
  age_years: number | null;
  sex: FormulaBranch | null;
  height_cm: number | null;
  activity: ActivityLevel | null;
  units: PreferredUnits;
};

export type CurrentTarget = {
  source: "calculated" | "manual";
  /** Saved by accepting a target check-in. */
  fromCheckIn: boolean;
  kcal: number;
  goal: "lose" | "maintain" | "gain" | null;
  pace: "gradual" | "steady" | null;
  macros: DefaultMacros;
  created_at: string;
};

type MacroText = Record<keyof DefaultMacros, string>;

const fieldClass = "field w-full min-w-0";
const macroFields: [keyof DefaultMacros, string][] = [["protein_g", "Protein"], ["carbs_g", "Carbohydrates"], ["fat_g", "Fat"], ["fiber_g", "Fiber"]];
const savedMessage = "New target saved.";
const { pounds_to_kilograms: lbToKg, inches_to_centimeters: inToCm, inches_per_foot: inPerFoot } = calculationConfig.unit_conversions;

// Option buttons. The selected look comes from aria-pressed on each button.
const choiceClass = "choice py-2 font-semibold";

function toText(macros: DefaultMacros): MacroText {
  return { protein_g: String(macros.protein_g), carbs_g: String(macros.carbs_g), fat_g: String(macros.fat_g), fiber_g: String(macros.fiber_g) };
}

// Whole grams, or null when a box is blank or not a whole number.
function fromText(text: MacroText): DefaultMacros | null {
  const values = macroFields.map(([name]) => (text[name].trim() === "" ? Number.NaN : Number(text[name])));
  if (values.some((value) => !Number.isInteger(value))) return null;
  const [protein_g, carbs_g, fat_g, fiber_g] = values;
  return { protein_g, carbs_g, fat_g, fiber_g };
}

function initialDetails(profile: SavedProfile, current: CurrentTarget | null, latestWeightKg: number | null): ProfileFormInput {
  const height = profile.height_cm === null ? { height: "", feet: "", inches: "" } : heightFields(profile.height_cm, profile.units);
  return {
    method: current?.source ?? "calculated",
    units: profile.units,
    age: profile.age_years === null ? "" : String(profile.age_years),
    ...height,
    weight: latestWeightKg === null ? "" : weightField(latestWeightKg, profile.units),
    sex: profile.sex ?? "",
    activity: profile.activity ?? "",
    goal: current?.goal ?? "",
    pace: current?.pace ?? "",
    targetKcal: current ? String(current.kcal) : "",
  };
}

function Field({ label, value, onChange, hint, error }: { label: string; value: string; onChange: (value: string) => void; hint?: string; error?: string }) {
  const errorId = useId();
  return (
    <div className="min-w-0">
      <label className="grid min-w-0 content-start gap-1 text-sm font-semibold">
        {label}
        <input aria-describedby={error ? errorId : undefined} aria-invalid={error ? true : undefined} className={fieldClass} inputMode="decimal" onChange={(event) => onChange(event.target.value)} type="text" value={value} />
        {hint && <span className="text-xs font-normal text-muted">{hint}</span>}
      </label>
      <FieldError id={errorId} message={error} />
    </div>
  );
}

export function ProfileForm({ profile, current, latestWeightKg }: { profile: SavedProfile; current: CurrentTarget | null; latestWeightKg: number | null }) {
  const [enteredDetails, setDetails] = useState<ProfileFormInput>(() => initialDetails(profile, current, latestWeightKg));
  // Under the BMI guard, Lose weight is hidden and a saved "lose" goal falls back to Maintain.
  const noLoss = enteredDetails.method === "calculated" && profileLossBlocked(enteredDetails);
  const details: ProfileFormInput = noLoss && enteredDetails.goal === "lose" ? { ...enteredDetails, goal: "maintain" } : enteredDetails;
  const { ref: formRef, errors, complete } = useMissingFields<HTMLDivElement>(missingTargetFields(details));
  const [preview, setPreview] = useState<{ key: string; computed: ComputedTarget }>();
  const [macros, setMacros] = useState<MacroText>();
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [saving, setSaving] = useState(false);

  // A newly saved target (from this form or from "Use X kcal" on the check-in card, both of which
  // re-render the page) becomes the starting value for "Enter my own target".
  const savedAt = current?.created_at ?? null;
  const [seenSavedAt, setSeenSavedAt] = useState(savedAt);
  if (savedAt !== seenSavedAt) {
    setSeenSavedAt(savedAt);
    if (current) setDetails((currentDetails) => ({ ...currentDetails, targetKcal: String(current.kcal) }));
  }

  const resultRef = useRef<HTMLElement>(null);

  // After Recalculate, bring the new target into view; it sits below the long form.
  useEffect(() => {
    if (!preview) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  }, [preview]);

  const detailsKey = JSON.stringify(details);
  const showPreview = preview && preview.key === detailsKey && macros;
  const weightUnit = details.units === "metric" ? "kg" : "lb";

  function update(changes: Partial<ProfileFormInput>) {
    setDetails((currentDetails) => ({ ...currentDetails, ...changes }));
    setMessage(undefined);
  }

  // Keeps the same height and weight when switching units. The pre-filled weight stays the
  // pre-filled weight, so switching units alone never creates a new weigh-in.
  function switchUnits(next: PreferredUnits) {
    if (next === details.units) return;
    const from = details.units;
    let weight = details.weight;
    if (latestWeightKg !== null && weight === weightField(latestWeightKg, from)) weight = weightField(latestWeightKg, next);
    else if (weight.trim() !== "" && Number.isFinite(Number(weight))) {
      const kg = from === "metric" ? Number(weight) : Number(weight) * lbToKg;
      weight = weightField(kg, next);
    }
    const cm = from === "metric"
      ? Number(details.height)
      : (Number(details.feet) * inPerFoot + (details.inches.trim() === "" ? 0 : Number(details.inches))) * inToCm;
    const hasHeight = from === "metric" ? details.height.trim() !== "" : details.feet.trim() !== "";
    const height = hasHeight && Number.isFinite(cm) && cm > 0 ? heightFields(cm, next) : { height: "", feet: "", inches: "" };
    update({ units: next, weight, ...height });
  }

  function recalculate() {
    setMessage(undefined);
    if (!complete()) {
      setError(undefined);
      setPreview(undefined);
      return;
    }
    const computed = computeProfileTarget(details, latestWeightKg);
    if (!computed.ok) {
      setError(computed.error);
      setPreview(undefined);
      return;
    }
    setError(undefined);
    setPreview({ key: detailsKey, computed: computed.data });
    // Keep the saved macros when the calorie target did not change, so earlier edits are not lost.
    const start = current && current.kcal === computed.data.target.target_kcal ? current.macros : computed.data.defaults;
    setMacros(toText(start));
  }

  const parsedMacros = macros ? fromText(macros) : null;
  const targetKcal = preview?.computed.target.target_kcal ?? 0;
  const macroCheck = parsedMacros ? validateMacroEdit(parsedMacros, targetKcal) : null;
  const macroError = !macros ? undefined : !parsedMacros ? "Enter whole grams for each macro." : macroCheck && !macroCheck.ok ? macroCheck.error : undefined;
  const mismatch = parsedMacros && macroCheck?.ok ? checkMacroMismatch(parsedMacros, targetKcal) : null;

  async function save() {
    if (!showPreview || !parsedMacros || macroError || saving) return;
    setSaving(true);
    setError(undefined);
    const result = await saveProfileAndTargetAction({ details, macros: parsedMacros }).catch(notSent);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setPreview(undefined);
    setMacros(undefined);
    setMessage(savedMessage);
  }

  return (
    <div className="mt-8 grid gap-[30px]">
      <section className="card">
        <h2 className="section-title">Current target</h2>
        {current ? (
          <>
            <p className="mt-3 metric">{current.kcal.toLocaleString("en-US")} kcal</p>
            <p className="mt-1 text-sm text-muted">
              {current.fromCheckIn ? "Adjusted by a check-in" : current.source === "calculated" ? "Calculated from your details" : "Entered by you"} · saved{" "}
              {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(current.created_at))}
            </p>
            {goalPaceLabel(current.goal, current.pace) && <p className="mt-1 text-sm font-semibold">Goal: {goalPaceLabel(current.goal, current.pace)}</p>}
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {macroFields.map(([name, label]) => (
                <div className="tile p-3" key={name}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="mt-1 text-lg font-bold">{current.macros[name]} g</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-muted">This is a starting estimate, not an exact number. Fiber is included in carbohydrates.</p>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted">No target saved yet.</p>
        )}
        {message && <p aria-live="polite" className="mt-3 text-sm font-semibold text-accent-text">{message}</p>}
      </section>

      <div className="scroll-mt-20" id="update-target" ref={formRef}>
        <h2 className="section-title">Update your target</h2>
        <p className="mt-1 text-sm text-muted">Change your details, then recalculate. Nothing is saved until you press Save.</p>

        {/* A two-column bento on wide screens: setup and details on top, activity beside goal below. One column on smaller screens. */}
        <div className="mt-5 grid gap-[30px] lg:grid-cols-2">
          <section className="card grid gap-5">
            <fieldset>
              <legend className="text-sm font-semibold">How to set the target</legend>
              <div className="mt-2 grid gap-2">
                <button aria-pressed={details.method === "calculated"} className={choiceClass} onClick={() => update({ method: "calculated" })} type="button">Calculate from my details</button>
                <button aria-pressed={details.method === "manual"} className={choiceClass} onClick={() => update({ method: "manual" })} type="button">Enter my own target</button>
              </div>
            </fieldset>

            <fieldset>
              <legend className="text-sm font-semibold">Units</legend>
              <div className="segmented mt-2 text-sm">
                {(["metric", "imperial"] as const).map((option) => (
                  <button
                    aria-pressed={details.units === option}
                    key={option}
                    onClick={() => switchUnits(option)}
                    type="button"
                  >
                    {option === "metric" ? "Metric (kg, cm)" : "Imperial (lb, ft, in)"}
                  </button>
                ))}
              </div>
            </fieldset>
          </section>

          <section className="card">
            <h3 className="text-sm font-semibold">Your details</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <Field
                hint={latestWeightKg !== null ? "From your latest weigh-in. A new value is saved as a new weigh-in." : undefined}
                error={errors.weight}
                label={`Current weight (${weightUnit})`}
                onChange={(weight) => update({ weight })}
                value={details.weight}
              />
              {details.method === "manual" && <Field error={errors.targetKcal} label="Calorie target (kcal)" onChange={(targetKcal) => update({ targetKcal })} value={details.targetKcal} />}
              {details.method === "calculated" && (
                <>
                  <Field
                    error={errors.age}
                    hint={profile.age_years !== null ? "The app never changes your age. Update it here." : undefined}
                    label={profile.age_years !== null ? "Age last entered" : "Age"}
                    onChange={(age) => update({ age })}
                    value={details.age}
                  />
                  {/* Height sits at the bottom of its row so it lines up with the Sex buttons, whose label wraps. */}
                  <div className="min-w-0 self-end">
                    {details.units === "metric" ? (
                      <Field error={errors.height} label="Height (cm)" onChange={(height) => update({ height })} value={details.height} />
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <Field error={errors.feet} label="Height (ft)" onChange={(feet) => update({ feet })} value={details.feet} />
                        <Field error={errors.inches} label="Height (in)" onChange={(inches) => update({ inches })} value={details.inches} />
                      </div>
                    )}
                  </div>
                  <fieldset className="min-w-0 self-end" {...groupError("sex-error", errors.sex)}>
                    <legend className="text-sm font-semibold">Sex (used in the calorie formula): Male / Female</legend>
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      {(["male", "female"] as const).map((option) => (
                        <button aria-pressed={details.sex === option} className={`${choiceClass} capitalize`} key={option} onClick={() => update({ sex: option })} type="button">{option}</button>
                      ))}
                    </div>
                    <FieldError id="sex-error" message={errors.sex} />
                  </fieldset>
                </>
              )}
            </div>
          </section>

          {details.method === "calculated" && (
            <>
              <section className="card">
                <fieldset {...groupError("activity-error", errors.activity)}>
                  <legend className="text-sm font-semibold">Activity level</legend>
                  <div className="mt-2 grid gap-2">
                    {activityOptions.map((option) => (
                      <label className="flex cursor-pointer gap-3 rounded-xl border border-edge bg-field p-3" key={option.value}>
                        <input checked={details.activity === option.value} name="activity" onChange={() => update({ activity: option.value })} type="radio" value={option.value} />
                        <span><span className="block font-semibold">{option.title}</span><span className="block text-sm text-muted">{option.detail}</span></span>
                      </label>
                    ))}
                  </div>
                  <FieldError id="activity-error" message={errors.activity} />
                </fieldset>
              </section>

              <section className="card">
                <fieldset {...groupError("goal-error", errors.goal)}>
                  <legend className="text-sm font-semibold">Goal</legend>
                  <div className="mt-2 grid gap-2">
                    {goalOptions.filter((option) => !noLoss || option.value !== "lose").map((option) => (
                      <button aria-pressed={details.goal === option.value} className={`${choiceClass} w-full`} key={option.value} onClick={() => update({ goal: option.value })} type="button">
                        <span className="block">{option.title}</span>
                        <span className="mt-1 block text-sm font-normal text-muted">{option.detail}</span>
                      </button>
                    ))}
                  </div>
                  <FieldError id="goal-error" message={errors.goal} />
                  {noLoss && <p className="mt-3 alert-warn" role="note">{UNDERWEIGHT_LOSS_MESSAGE}</p>}
                </fieldset>

                {(details.goal === "lose" || details.goal === "gain") && (
                  <fieldset className="mt-5 border-t border-line pt-4" {...groupError("pace-error", errors.pace)}>
                    <legend className="sr-only">How fast?</legend>
                    <p aria-hidden className="text-sm font-semibold">How fast?</p>
                    <div className="mt-2 grid gap-2">
                      {paceOptions[details.goal].map((option) => (
                        <button aria-pressed={details.pace === option.value} className={`${choiceClass} w-full`} key={option.value} onClick={() => update({ pace: option.value })} type="button">
                          <span className="block">{option.title}</span>
                          <span className="mt-1 block text-sm font-normal text-muted">{option.detail}</span>
                        </button>
                      ))}
                    </div>
                    <FieldError id="pace-error" message={errors.pace} />
                  </fieldset>
                )}
              </section>
            </>
          )}
        </div>

        <div className="mt-[30px] grid gap-3">
          {error && <p aria-live="polite" className="alert-danger">{error}</p>}
          {preview && preview.key !== detailsKey && <p className="text-sm text-muted">Your details changed. Recalculate to see the new target.</p>}
          <button className="btn-primary w-fit" onClick={recalculate} type="button">Recalculate</button>
        </div>
      </div>

      {showPreview && (
        <section aria-live="polite" className="card scroll-mt-6" ref={resultRef}>
          <h2 className="section-title">New target</h2>
          <p className="mt-3 metric">{targetKcal.toLocaleString("en-US")} kcal</p>
          <p className="mt-1 text-sm text-muted">Not saved yet. This is a starting estimate, not an exact number.</p>
          {preview.computed.floor_explanation && <p className="mt-3 alert-warn">{preview.computed.floor_explanation}</p>}
          {preview.computed.body_log && <p className="mt-3 text-sm text-muted">Your new weight will be saved as a weigh-in.</p>}

          <h3 className="mt-5 font-bold">Daily macros</h3>
          <p className="mt-1 text-sm text-muted">Edit grams if needed. Your calorie target stays at {targetKcal.toLocaleString("en-US")} kcal.</p>
          <div className="mt-3 grid grid-cols-2 items-end gap-3 sm:grid-cols-4">
            {macroFields.map(([name, label]) => (
              <Field key={name} label={`${label} (g)`} onChange={(value) => setMacros((text) => (text ? { ...text, [name]: value } : text))} value={macros[name]} />
            ))}
          </div>
          {macroError && <p className="mt-3 alert-danger">{macroError}</p>}
          {mismatch?.ok && mismatch.data.warning && (
            <p className="mt-3 alert-warn">Your macro calories differ from the target by more than 5%. This is a warning only; your calorie target has not changed.</p>
          )}
          <p className="mt-3 text-sm text-muted">Fiber is included in carbohydrates.</p>
          <button className="mt-4 btn-primary w-fit disabled:cursor-not-allowed disabled:opacity-60" disabled={saving || Boolean(macroError)} onClick={save} type="button">
            {saving ? "Saving…" : "Save new target"}
          </button>
        </section>
      )}
    </div>
  );
}
