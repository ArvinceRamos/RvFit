import type { createClient } from "@/lib/supabase/server";

/**
 * The Supabase client the shared loaders and services take. On the website it is the server client
 * with the user's cookies; in the phone app it is the app's client (mobile/src/lib/supabase.ts).
 * Row-level security limits both to the signed-in user's rows.
 */
export type DbClient = Awaited<ReturnType<typeof createClient>>;

/**
 * What a shared service needs: the client and the signed-in user's ID. The website takes the ID from
 * the verified token (getActionUser), the app from its session. Neither takes it from the screen.
 */
export type ServiceContext = { supabase: DbClient; userId: string };

/** For a service whose checks depend on the user's calendar date ("YYYY-MM-DD"). */
export type DatedServiceContext = ServiceContext & { today: string };

export type ServiceResult = { ok: true } | { ok: false; error: string };

/**
 * When a reply is lost, the save may have reached the database. The same entry sent again within this
 * time is taken as that save, not as a second one.
 */
export const resendWindowMs = 10 * 60 * 1000;
