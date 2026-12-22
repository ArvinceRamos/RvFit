"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { deleteOwnFoodAction, saveOwnFoodAction } from "@/app/foods/actions";
import { Icon } from "@/components/icon";
import { FieldError, useMissingFields } from "@/components/missing-fields";
import { formatFiber } from "@/lib/food-catalog";
import { describeNutrition, itemNutrition } from "@/lib/meal";
import type { BuilderFood } from "@/lib/meal-foods";
import { notSent } from "@/lib/not-sent";
import {
  checkOwnFood,
  emptyOwnFood,
  maxFoodNameLength,
  ownFoodAllergyNote,
  ownFoodEditNote,
  ownFoodFields,
  ownFoodHint,
  type OwnFoodField,
  type OwnFoodFields,
  type OwnFoodProblems,
} from "@/lib/own-food";

function Field({ label, hint, error, numeric = true, ...input }: {
  label: string;
  hint?: string;
  error?: string;
  numeric?: boolean;
} & Pick<React.ComponentProps<"input">, "value" | "onChange" | "maxLength" | "ref">) {
  const errorId = useId();
  return (
    <div className="min-w-0">
      <label className="grid min-w-0 content-start gap-1 font-semibold">
        {label}
        <input {...input} aria-describedby={error ? errorId : undefined} aria-invalid={error ? true : undefined} autoComplete="off" className="field w-full min-w-0" inputMode={numeric ? "decimal" : undefined} type="text" />
        {hint && <span className="side-note">{hint}</span>}
      </label>
      <FieldError id={errorId} message={error} />
    </div>
  );
}

/** Add or change a user's own food. food is null for a new one, and searchText is then what was typed in the search. */
export function OwnFoodForm({ food, searchText, onSaved, onCancel }: {
  food: BuilderFood | null;
  searchText?: string;
  onSaved: (food: BuilderFood) => void;
  onCancel: () => void;
}) {
  const [fields, setFields] = useState<OwnFoodFields>(() => (food ? ownFoodFields(food) : emptyOwnFood(searchText)));
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const name = useRef<HTMLInputElement>(null);
  const checked = checkOwnFood(fields);
  const { ref, errors, complete } = useMissingFields<HTMLFormElement, OwnFoodProblems>(checked.ok ? {} : checked.problems);
  const hint = ownFoodHint(fields);

  // A new food opens in place of another form, so the focus moves to its first box.
  useEffect(() => {
    if (!food) name.current?.focus();
  }, [food]);

  const set = (field: OwnFoodField) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setFields((current) => ({ ...current, [field]: event.target.value }));
    setError(undefined);
  };

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    if (!complete()) return;
    setSaving(true);
    const result = await saveOwnFoodAction(food?.id ?? null, fields).catch(notSent);
    setSaving(false);
    if (result.ok) onSaved(result.food);
    else setError(result.error);
  }

  return (
    <form className="card grid max-w-xl gap-4" noValidate onSubmit={submit} ref={ref}>
      <Field error={errors.name} label="Name" maxLength={maxFoodNameLength} numeric={false} onChange={set("name")} ref={name} value={fields.name} />
      <Field error={errors.grams} hint="From the label: for example 100, or the grams in one serving." label="Grams these numbers are for" onChange={set("grams")} value={fields.grams} />
      <div className="grid grid-cols-2 items-start gap-4">
        <Field error={errors.kcal} label="Calories (kcal)" onChange={set("kcal")} value={fields.kcal} />
        <Field error={errors.protein} label="Protein (g)" onChange={set("protein")} value={fields.protein} />
        <Field error={errors.carbs} label="Carbs (g)" onChange={set("carbs")} value={fields.carbs} />
        <Field error={errors.fat} label="Fat (g)" onChange={set("fat")} value={fields.fat} />
      </div>
      <Field error={errors.fiber} hint="Leave it blank if you do not know." label="Fiber (g, optional)" onChange={set("fiber")} value={fields.fiber} />
      {checked.ok && Number(fields.grams) !== 100 && (
        <p className="side-note">Per 100 g: {describeNutrition(itemNutrition(checked.data, 100))} · Fiber {formatFiber(checked.data.fiber_g_per_100g).toLowerCase()}</p>
      )}
      {/* Always there, so a screen reader hears the hint when it comes. Empty, it takes no room. */}
      <div aria-live="polite" className={hint ? undefined : "-mt-4"}>{hint && <p className="alert-warn">{hint}</p>}</div>
      <p className="side-note">{ownFoodAllergyNote}</p>
      {food && <p className="side-note">{ownFoodEditNote}</p>}
      {error && <p className="alert-danger" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="btn-primary" disabled={saving} type="submit">{saving ? "Saving…" : "Save food"}</button>
        <button className="btn-ghost" disabled={saving} onClick={onCancel} type="button">Cancel</button>
      </div>
    </form>
  );
}

/** The form on its own page (/foods/new and /foods/[id]). Both ways out go back to Browse foods. */
export function OwnFoodPageForm({ food }: { food: BuilderFood | null }) {
  const router = useRouter();
  return <OwnFoodForm food={food} onCancel={() => router.push("/foods")} onSaved={() => router.push("/foods?saved=food")} />;
}

// On the page of an own food. Asks first, then goes back to Browse foods.
export function DeleteFoodButton({ foodId }: { foodId: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function confirmDelete() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const result = await deleteOwnFoodAction(foodId).catch(notSent);
    if (result.ok) return router.replace("/foods?saved=deleted");
    setBusy(false);
    setError(result.error);
  }

  if (!asking) {
    return (
      <button className="btn-ghost btn-sm -mr-3" onClick={() => setAsking(true)} type="button">
        <Icon name="delete" />
        Delete
      </button>
    );
  }
  return (
    <div aria-label="Confirm delete" className="grid gap-1" role="group">
      <div className="flex flex-wrap items-center gap-2">
        <p><span className="font-semibold">Delete this food?</span> Meals that have it keep it.</p>
        <button className="btn-danger-outline btn-sm" disabled={busy} onClick={confirmDelete} type="button">{busy ? "Deleting…" : "Yes"}</button>
        <button className="btn-ghost btn-sm" disabled={busy} onClick={() => { setAsking(false); setError(undefined); }} type="button">No</button>
      </div>
      {error && <p className="text-danger" role="alert">{error}</p>}
    </div>
  );
}
