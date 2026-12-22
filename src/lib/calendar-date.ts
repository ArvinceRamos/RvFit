// Plain calendar dates ("YYYY-MM-DD"), shared by the website and the phone app.
// A calendar date has no time or time zone, so it is formatted from its parts: new Date("2026-12-22")
// would be midnight UTC, which is the day before in the Americas.
// The server works out the user's date with todayIn (src/lib/time-zone.ts) from the time zone the browser sends.

// The device's calendar date now. On the web it matches the server's date for this user, because the
// browser sends this same time zone in the rvfit-tz cookie.
export function localToday(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function toLocalDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

const mediumFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });
const longDayFormat = new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" });
const shortDayFormat = new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric" });

// Example: "Dec 22, 2026".
export function formatCalendarDate(value: string): string {
  return mediumFormat.format(toLocalDate(value));
}

// Example: "Tuesday, December 22". Under the title on Today.
export function formatLongDay(value: string): string {
  return longDayFormat.format(toLocalDate(value));
}

// Example: "Tue, Dec 22". For day headings in Food and the meal planner.
export function formatShortDay(value: string): string {
  return shortDayFormat.format(toLocalDate(value));
}
