import { unstable_rethrow } from "next/navigation";

export const notSentError = "Could not reach RvFit, so this may not be saved. Check your connection and try again.";

/**
 * For a server action that never answered (no connection, or its reply was lost): `action().catch(notSent)`.
 * The form then shows the message and stays filled in. A redirect from an action also arrives as an error,
 * so Next.js gets its own errors back.
 */
export function notSent(error: unknown): { ok: false; error: string } {
  unstable_rethrow(error);
  return { ok: false, error: notSentError };
}
