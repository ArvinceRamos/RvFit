import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Only the pages that read the session on the server, plus the landing page, log in and sign up (signed-in
  // users are sent on to Today). Without a session those never wait on Supabase, and other public pages,
  // /api/health and static files never do.
  // Keep this list in step with the pages that call requireUser or use SetupFrame (checked in src/proxy.test.ts).
  matcher: [
    "/",
    "/dashboard",
    "/foods/:path*",
    "/meals/:path*",
    "/profile/:path*",
    "/progress",
    "/week",
    "/workouts/:path*",
    "/start",
    "/calculate",
    "/manual",
    "/results",
    "/login",
    "/signup",
  ],
};
