import { getActionUser } from "@/lib/supabase/auth";
import { AuthFrame } from "./auth-frame";
import { PlainFrame } from "./frame-shell";

// The frame of the target setup pages (start, calculate, manual, results). Guests get the plain page;
// signed-in users keep the app menu. Pages that use it must be in the matcher in src/proxy.ts.
export async function SetupFrame({ children }: { children: React.ReactNode }) {
  if (!(await getActionUser())) return <PlainFrame>{children}</PlainFrame>;
  return (
    <AuthFrame showNav>
      <div className="card mx-auto max-w-xl">{children}</div>
    </AuthFrame>
  );
}
