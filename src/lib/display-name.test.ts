import { describe, expect, it } from "vitest";
import { maxDisplayNameLength, savedDisplayName, todayLine, validateDisplayName } from "./display-name";

describe("savedDisplayName", () => {
  it("prefers display_name, then Google fields", () => {
    expect(savedDisplayName({ display_name: "Sam Lee", full_name: "Other" })).toBe("Sam Lee");
    expect(savedDisplayName({ full_name: "Ana Cruz" })).toBe("Ana Cruz");
    expect(savedDisplayName({ given_name: "Ben" })).toBe("Ben");
  });
  it("skips blank values and returns empty when there is no name", () => {
    expect(savedDisplayName({ display_name: "  ", name: "Kai" })).toBe("Kai");
    expect(savedDisplayName({})).toBe("");
    expect(savedDisplayName(undefined)).toBe("");
    expect(savedDisplayName({ display_name: 5 })).toBe("");
  });
});

describe("todayLine", () => {
  it("is the date, with the first name when there is one", () => {
    expect(todayLine({ display_name: "Sam  Lee" }, "2026-12-22")).toBe("Hi Sam · Tuesday, December 22");
    expect(todayLine({}, "2026-12-22")).toBe("Tuesday, December 22");
  });
});

describe("validateDisplayName", () => {
  it("trims and collapses spaces", () => {
    expect(validateDisplayName("  Sam   Lee ")).toEqual({ ok: true, name: "Sam Lee" });
  });
  it("allows empty to clear the name", () => {
    expect(validateDisplayName("")).toEqual({ ok: true, name: "" });
  });
  it("rejects long and non-string values", () => {
    expect(validateDisplayName("a".repeat(maxDisplayNameLength + 1)).ok).toBe(false);
    expect(validateDisplayName(null).ok).toBe(false);
  });
});
