import Link from "next/link";
import type { WeekStrip as WeekStripData } from "@/lib/rewards";

// Monday to Sunday in Today's title row: a filled circle is a day with food logged, a dot is a workout, a ring is today.
// A missed day and a later day look the same, on purpose. The line under it opens Week, and its tap area is the whole strip.
export function WeekStrip({ days, daysText, workoutsText }: WeekStripData) {
  return (
    <div className="relative shrink-0">
      <ol aria-label="This week" className="flex justify-end gap-1">
        {days.map((day) => (
          <li
            aria-current={day.isToday ? "date" : undefined}
            className={`relative grid size-7 place-items-center rounded-full border text-xs font-semibold ${day.food ? "border-accent-soft bg-accent-soft text-on-accent" : "border-line text-muted"} ${day.isToday ? "outline-2 outline-offset-1 outline-selected-edge" : ""}`}
            key={day.date}
          >
            <span aria-hidden className={day.workout ? "-mt-1.5" : ""}>{day.letter}</span>
            {day.workout && <span aria-hidden className={`absolute bottom-1 size-1.5 rounded-full ${day.food ? "bg-on-accent" : "bg-accent-text"}`} />}
            <span className="sr-only">{day.words}</span>
          </li>
        ))}
      </ol>
      <Link className="mt-1 flex items-center justify-end gap-1 side-note after:absolute after:-inset-1 after:rounded-xl hover:text-ink" href="/week">
        <span className={daysText || workoutsText ? "sr-only" : ""}>This week</span>
        {daysText && <span>{daysText}</span>}
        {daysText && workoutsText && <span aria-hidden>·</span>}
        {workoutsText && <span>{workoutsText}</span>}
      </Link>
    </div>
  );
}

// Last week in one line, on Monday until something is logged (isRecapTime in src/lib/rewards.ts).
export function WeekRecap({ text }: { text: string }) {
  return <p className="mt-4 tile px-3 py-2"><span className="font-semibold">Last week</span> <span className="text-muted">{text}</span></p>;
}
