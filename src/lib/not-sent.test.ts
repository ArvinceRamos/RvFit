import { redirect } from "next/navigation";
import { describe, expect, it } from "vitest";
import { notSent, notSentError } from "./not-sent";

describe("notSent", () => {
  it("turns a lost connection into a message the form can show", () => {
    expect(notSent(new TypeError("Failed to fetch"))).toEqual({ ok: false, error: notSentError });
  });

  it("lets a redirect through", () => {
    let redirectError: unknown;
    try {
      redirect("/");
    } catch (error) {
      redirectError = error;
    }
    expect(() => notSent(redirectError)).toThrow();
  });
});
