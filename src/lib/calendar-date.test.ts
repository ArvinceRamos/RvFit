import { describe, expect, it } from "vitest";
import { formatCalendarDate, formatLongDay, formatShortDay, localToday } from "@/lib/calendar-date";

describe("localToday", () => {
  it("is the device's calendar date, not the UTC one", () => {
    // 23:30 on Dec 22 by the device's clock, whatever its time zone.
    expect(localToday(new Date(2026, 11, 22, 23, 30))).toBe("2026-12-22");
    expect(localToday(new Date(2026, 0, 5, 0, 5))).toBe("2026-01-05");
  });
});

describe("calendar date formats", () => {
  it("formats the date itself, never shifted by a time zone", () => {
    expect(formatCalendarDate("2026-10-06")).toBe("Oct 6, 2026");
    expect(formatCalendarDate("2026-01-01")).toBe("Jan 1, 2026");
    expect(formatLongDay("2026-12-22")).toBe("Tuesday, December 22");
    expect(formatShortDay("2026-12-22")).toBe("Tue, Dec 22");
    expect(formatShortDay("2027-01-01")).toBe("Fri, Jan 1");
  });
});
