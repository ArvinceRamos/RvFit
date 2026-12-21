import { Icon } from "@/components/icon";
import Link from "next/link";
import { setupSteps, type SetupFlags } from "@/lib/setup-steps";

// The whole of Today on a first visit (isFirstVisit). Only the next step has a button. Later, Today shows
// one open step at a time in its next-step slot.
export function SetupCard({ flags }: { flags: SetupFlags }) {
  const steps = setupSteps(flags);
  const doneCount = steps.filter((step) => step.done).length;
  const next = steps.find((step) => !step.done);

  return (
    <section aria-labelledby="setup-title" className="card mt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title" id="setup-title">Get set up</h2>
        <p className="text-sm text-muted">{doneCount} of {steps.length} done</p>
      </div>
      <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-track">
        <div className="h-full rounded-full bg-accent" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, index) => (
          <li
            className={`rounded-xl border p-3 ${step === next ? "border-selected-edge bg-selected" : "border-line"}`}
            key={step.key}
          >
            <p className="flex items-center gap-2 text-sm font-semibold">
              <span
                aria-hidden
                className={`grid size-5 shrink-0 place-items-center rounded-full text-xs ${step.done ? "bg-accent text-on-accent" : "border border-edge text-muted"}`}
              >
                {step.done ? <Icon className="size-3" name="check" /> : index + 1}
              </span>
              <span className={step.done ? "text-muted line-through" : ""}>{step.title}</span>
              <span className="sr-only">{step.done ? "(done)" : "(not done yet)"}</span>
            </p>
            {!step.done && <p className="mt-1 text-sm text-muted">{step.detail}</p>}
            {step === next && <Link className="btn-primary mt-3" href={step.href}>{step.action}</Link>}
          </li>
        ))}
      </ol>
    </section>
  );
}
