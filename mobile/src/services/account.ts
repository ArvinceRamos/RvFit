import * as profile from "@/lib/profile-service";
import { profileSignInErrors } from "@/lib/profile-service";
import { saveInitialGuestDraft, type SaveGuestDraftResult } from "@/lib/save-guest-draft";
import { logError } from "@/lib/log";
import { env } from "~/lib/env";
import { sharedClient, supabase } from "~/lib/supabase";
import { currentContext, currentUserId, type ActionResult } from "./session";

// The app's side of src/app/account/actions.ts, src/app/profile/name-action.ts and
// src/app/profile/delete-account-action.ts. The guest draft save is in src/lib/save-guest-draft.ts and
// the weigh-in and name saves are in src/lib/profile-service.ts, shared with the website.

export async function saveGuestDraft(rawDraft: unknown): Promise<SaveGuestDraftResult> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "You must be signed in to save your draft." };
  return saveInitialGuestDraft(sharedClient, userId, rawDraft);
}

export async function saveWeighIn(rawFields: unknown, preferredUnits: unknown): Promise<ActionResult> {
  const context = await currentContext();
  return context ? profile.saveWeighIn(context, rawFields, preferredUnits) : { ok: false, error: profileSignInErrors.saveWeighIn };
}

// Saves the optional name in the user's auth metadata. Nothing is stored in our tables. The app's
// client keeps the new name in its session itself, so there is no token refresh as on the website.
export async function saveDisplayName(raw: unknown): Promise<ActionResult> {
  const context = await currentContext();
  return context ? profile.saveDisplayName(context, raw) : { ok: false, error: profileSignInErrors.saveName };
}

const deleteFailed = "Your account could not be deleted. Nothing was removed. Please try again.";

/**
 * Deletes the signed-in account through the web app's /api/account endpoint, because deleting a user
 * needs the server-only admin key, which never ships in the app. The endpoint checks the token with
 * Supabase Auth and deletes only that user. Then this phone's session is cleared.
 */
export async function deleteAccount(): Promise<ActionResult> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, error: "You must be signed in to delete your account." };
  if (!env.webUrl) return { ok: false, error: "Account deletion is not set up in this build (EXPO_PUBLIC_WEB_URL is missing). Nothing was removed." };

  let response: Response;
  try {
    response = await fetch(`${env.webUrl}/api/account`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  } catch (error) {
    logError("account.delete", error);
    return { ok: false, error: "We could not reach the server. Check your connection and try again. Nothing was removed." };
  }
  if (response.status === 401) return { ok: false, error: "You must be signed in to delete your account." };
  if (!response.ok) return { ok: false, error: deleteFailed };

  // The account is gone, so only clear this phone's session. A failure here must not hide that.
  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {}
  return { ok: true };
}
