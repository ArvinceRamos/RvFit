import { describe, expect, it } from "vitest";
import { authCookieNames, expiredCookie, isSessionMissing } from "@/lib/log-out";

describe("isSessionMissing", () => {
  it("is true for the error auth-js gives after a log-out on another device", () => {
    const error = Object.assign(new Error("Auth session missing!"), { name: "AuthSessionMissingError", status: 400 });
    expect(isSessionMissing(error)).toBe(true);
  });

  it("is false for other failures, so a real failure still says Try again", () => {
    expect(isSessionMissing(new TypeError("Failed to fetch"))).toBe(false);
    expect(isSessionMissing({ name: "AuthApiError", status: 500 })).toBe(false);
    expect(isSessionMissing(null)).toBe(false);
    expect(isSessionMissing("Auth session missing!")).toBe(false);
  });
});

describe("authCookieNames", () => {
  it("finds the session cookie, its parts and the code verifier, and nothing else", () => {
    const cookies =
      "rvfit-tz=Asia%2FManila; sb-127-auth-token.0=base64-abc; sb-127-auth-token.1=def; sb-127-auth-token-code-verifier=x; theme=dark";
    expect(authCookieNames(cookies)).toEqual(["sb-127-auth-token.0", "sb-127-auth-token.1", "sb-127-auth-token-code-verifier"]);
    expect(authCookieNames("sb-abcd-auth-token=v")).toEqual(["sb-abcd-auth-token"]);
  });

  it("finds nothing in an empty cookie string", () => {
    expect(authCookieNames("")).toEqual([]);
  });
});

describe("expiredCookie", () => {
  it("deletes the cookie for the whole site", () => {
    expect(expiredCookie("sb-127-auth-token")).toBe("sb-127-auth-token=;path=/;max-age=0;samesite=lax");
  });
});
