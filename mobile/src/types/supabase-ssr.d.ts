// Type-check only (mapped in tsconfig.json; nothing in the app imports @supabase/ssr when it runs).
// The shared code in ../src/lib names its Supabase client type through the website's server client
// (src/lib/supabase/server.ts, built with @supabase/ssr and the website's own copy of supabase-js).
// The two copies' client classes never match, so here that client is the app's own supabase-js client.
// The app's client (src/lib/supabase.ts) is then checked against the shared loaders and services
// without a cast, and the shared code is also checked against the app's supabase-js version.
import type { SupabaseClient } from "@supabase/supabase-js";

type CookieToSet = { name: string; value: string; options: object };

export declare function createServerClient(
  supabaseUrl: string,
  supabaseKey: string,
  options: { cookies: { getAll(): { name: string; value: string }[]; setAll(cookiesToSet: CookieToSet[]): void } },
): SupabaseClient;
