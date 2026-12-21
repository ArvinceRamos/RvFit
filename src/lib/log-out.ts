// Log out on the website when the session was already ended elsewhere.
// A log-out in the phone app ends every session. The website's auth library (auth-js 2.76) then answers
// signOut() with "Auth session missing!" and keeps its cookies, so Log out failed until the old token expired.
// That error means the session is already gone: clear the cookies and finish logging out.
// Kept free of Next and the DOM so it can be tested.

export function isSessionMissing(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { name?: unknown }).name === "AuthSessionMissingError";
}

// Supabase keeps the session in "sb-<project>-auth-token" (split into ".0", ".1" when long) and the
// sign-in code in "sb-<project>-auth-token-code-verifier".
const AUTH_COOKIE = /^sb-.+-auth-token(-code-verifier)?(\.\d+)?$/;

// The Supabase auth cookie names in a document.cookie string.
export function authCookieNames(cookieHeader: string): string[] {
  return cookieHeader
    .split(";")
    .map((pair) => pair.split("=")[0].trim())
    .filter((name) => AUTH_COOKIE.test(name));
}

// What document.cookie takes to delete a cookie set by the Supabase client (whole site).
export function expiredCookie(name: string): string {
  return `${name}=;path=/;max-age=0;samesite=lax`;
}
