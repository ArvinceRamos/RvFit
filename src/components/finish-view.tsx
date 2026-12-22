import Link from "next/link";
import { serif } from "@/app/serif";
import { formatLongDay } from "@/lib/calendar-date";
import type { FinishResult } from "@/lib/finish-data";

// One mark for each set, close together for one exercise. They light up in the order the sets were done, once, in under
// a second (.set-mark). They are a picture of the number beside them, so a screen reader skips them.
function SetMarks({ groups, count }: { groups: number[]; count: number }) {
  const before = groups.map((_, index) => groups.slice(0, index).reduce((sum, sets) => sum + sets, 0));
  return (
    <div aria-hidden className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
      {groups.map((sets, group) => (
        <div className="flex gap-1" key={group}>
          {Array.from({ length: sets }, (_, index) => (
            <span className="set-mark" key={index} style={{ animationDelay: `${Math.round(((before[group] + index) / count) * 600)}ms` }} />
          ))}
        </div>
      ))}
    </div>
  );
}

// The screen after a new workout is saved: the app's one big rewarding moment. What was done comes first, then what went
// up. What did not go up is never mentioned. One button leads on.
export function FinishView({ result }: { result: FinishResult }) {
  const back = <Link className="btn-primary w-full sm:w-auto" href="/dashboard">Back to Today</Link>;
  if (!result.ok) {
    return (
      <>
        <h1 className="page-title">Workout</h1>
        <p className="alert-danger mb-6 mt-4" role="alert">{result.error}</p>
        {back}
      </>
    );
  }

  const { dayName, performedOn, groups, setCount, detail, gains, done, first, week } = result.finish;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-x-8 lg:py-8">
      <div>
        <p className="side-note">{dayName} · {formatLongDay(performedOn)}</p>
        <h1 className="finish-title mt-2">Workout <em className={`${serif.className} text-accent-text`}>done.</em></h1>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 lg:justify-start lg:gap-x-12">
          <div>
            <p><span className="metric-main">{setCount}</span> <span className="ml-1 text-xl font-medium">{setCount === 1 ? "set" : "sets"}</span></p>
            <p className="mt-1 side-note">{detail}</p>
          </div>
          {week && (
            <div>
              <p className="metric">{week.count}</p>
              <p className="mt-1 side-note">{week.words}</p>
            </div>
          )}
        </div>
        <SetMarks count={setCount} groups={groups} />
      </div>

      <section className="card self-start lg:row-span-2">
        <h2 className="section-title">{gains.length > 0 ? "Up since last time" : "What you did"}</h2>
        <ul className="mt-2 divide-y divide-line">
          {gains.length > 0
            ? gains.map((gain) => (
                <li className="py-3 last:pb-0" key={gain.name}>
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3 font-semibold">{gain.name} <span className="text-accent-text">{gain.change}</span></p>
                  <p className="side-note">{gain.detail}</p>
                </li>
              ))
            : done.map((exercise) => (
                <li className="py-3 last:pb-0" key={exercise.name}>
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3 font-semibold">{exercise.name} <span className="side-note">{exercise.sets}</span></p>
                  {exercise.best && <p className="side-note">Best set: {exercise.best}</p>}
                </li>
              ))}
        </ul>
        {first && <p className="mt-3 border-t border-line pt-3 side-note">Next time, anything that goes up shows here.</p>}
      </section>

      <div className="self-start">{back}</div>
    </div>
  );
}
