import Link from "next/link";
import { AccountCard } from "@/components/account-card";
import { AuthFrame } from "@/components/auth-frame";
import { DeleteAccountSection } from "@/components/delete-account-section";
import { savedDisplayName } from "@/lib/display-name";
import { requestClock } from "@/lib/request-clock";
import { requireUser } from "@/lib/supabase/auth";
import { loadCurrentTarget, targetSourceLabel } from "@/lib/target-data";
import { goalPaceLabel } from "@/lib/target-options";

const settingsLinks = [
  { href: "/profile/target", title: "Change target", detail: "Your details, goal and calories" },
  { href: "/workouts/plan", title: "Training plan", detail: "Experience, equipment and days" },
  { href: "/meals/settings", title: "Food settings", detail: "Allergies and foods to avoid" },
];

// Me: the target at a glance, the three places to change things, then the account.
export default async function ProfilePage() {
  const [{ supabase, user }, { timeZone }] = await Promise.all([requireUser(), requestClock()]);
  const target = await loadCurrentTarget(supabase);
  const goalLabel = target && target !== "error" ? goalPaceLabel(target.goal, target.pace) : null;

  return (
    <AuthFrame showNav>
      <h1 className="page-title">Me</h1>
      <div className="card-grid mt-4 items-start md:grid-cols-2">
        <section className="card">
          <h2 className="section-title">Current target</h2>
          {target === "error" ? (
            <p className="alert-danger mt-3" role="alert">Your target could not be loaded. Please try again.</p>
          ) : !target ? (
            // The profile and its age confirmation are created when the first target is saved.
            <p className="mt-3 text-muted">
              You do not have a saved target yet. <Link className="font-semibold text-ink underline" href="/start">Set up a target</Link>, then press Save to my account.
            </p>
          ) : (
            <>
              <p className="mt-2 metric">{target.kcal.toLocaleString("en-US")} kcal</p>
              {goalLabel && <p className="mt-1 font-semibold">Goal: {goalLabel}</p>}
              <p className="mt-1">
                Protein {target.macros.protein_g}&nbsp;g · Carbs {target.macros.carbs_g}&nbsp;g · Fat {target.macros.fat_g}&nbsp;g · <span className="whitespace-nowrap">Fiber {target.macros.fiber_g} g</span>
              </p>
              <p className="mt-2 side-note">
                {targetSourceLabel(target)} · {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone }).format(new Date(target.created_at))}
              </p>
            </>
          )}
        </section>

        <nav aria-label="Settings" className="card !py-1">
          <ul className="divide-y divide-line">
            {settingsLinks.filter((link) => target || link.href !== "/profile/target").map((link) => (
              <li key={link.href}>
                <Link className="flex min-h-14 items-center justify-between gap-3 py-1" href={link.href}>
                  <span>
                    <span className="block font-semibold">{link.title}</span>
                    <span className="block side-note">{link.detail}</span>
                  </span>
                  <span aria-hidden className="text-muted">▸</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <AccountCard email={user.email ?? ""} name={savedDisplayName(user.user_metadata)} />
      <DeleteAccountSection />
    </AuthFrame>
  );
}
