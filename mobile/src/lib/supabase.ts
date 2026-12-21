import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import { env } from "./env";
import { secureStorage } from "./secure-storage";
import type { DbClient } from "@/lib/service-context";

// The one Supabase client for the app. It uses the public anon key and the signed-in user's token,
// so row-level security limits every read and write to the user's own rows, exactly as on the web.
// PKCE makes email links (confirmation, password reset) return a one-time code that only this
// install can exchange, because the code verifier is kept in this device's secure storage.
export const supabase: SupabaseClient = createClient(env.supabaseUrl || "http://127.0.0.1:54321", env.supabaseAnonKey || "missing", {
  auth: {
    storage: secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: "pkce",
  },
  // React Query retries whole screen loads and knows when the phone is offline (src/lib/query.ts).
  // PostgREST's own read retries on top of that kept an offline screen on its spinner for about a minute.
  db: { retry: false },
});

// Refresh the session only while the app is in the foreground, as the Supabase guide for React Native asks.
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}

/**
 * The client as the shared loaders and services in ../src/lib take it (DbClient). It is the same
 * client, type-checked without a cast: in the app's type-check, src/types/supabase-ssr.d.ts makes
 * DbClient the app's own supabase-js client type.
 */
export const sharedClient: DbClient = supabase;
