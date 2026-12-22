import Link from "next/link";
import { Logo } from "./logo";
import { AppFooter } from "./app-footer";
import { ThemeToggle } from "./theme-toggle";

// The page frame without the signed-in menu, so pages that use it (error, not found, legal, guest)
// never load the menu or the logout code. AuthFrame passes the menu in as nav.
// Signed-in pages (with nav) are 1152px wide. Login, sign-up, password, error, and guest pages are
// narrow and sit on one floating card, so they feel like the landing page's panels.
// tabBar is the phone tab bar; the page leaves room for it at the bottom.
export function FrameShell({ children, nav, tabBar }: { children: React.ReactNode; nav?: React.ReactNode; tabBar?: React.ReactNode }) {
  const width = nav ? "max-w-6xl" : "max-w-xl";
  return (
    <div className={`app flex min-h-screen flex-col text-ink ${tabBar ? "pb-[var(--tab-bar-space)] md:pb-0" : ""}`}>
      {/* Sticky glass header: content scrolls under it, so the blur has something to do. */}
      <header className="surface-float sticky top-0 z-20 !rounded-none !border-x-0 !border-t-0 py-1.5 !shadow-none">
        {/* The side padding is inside the width, as in main, so the header lines up with the page. */}
        <div className={`mx-auto flex w-full items-center gap-3 px-4 sm:gap-6 sm:px-5 ${width}`}>
          <Link className="flex min-h-11 items-center text-lg font-bold tracking-tight shrink-0" href={nav ? "/dashboard" : "/"}><Logo /></Link>
          {/* Signed in, the day/night switch and Log out are on Me. */}
          {nav ?? <div className="ml-auto flex"><ThemeToggle /></div>}
        </div>
      </header>
      {nav ? (
        <main className={`mx-auto w-full ${width} flex-1 px-4 py-6 sm:px-5 md:py-8`}>{children}</main>
      ) : (
        <main className={`mx-auto w-full ${width} flex-1 px-4 py-8 sm:px-5 sm:py-14`}>
          <div className="surface-float rounded-[28px] p-6 sm:p-8">{children}</div>
        </main>
      )}
      <AppFooter />
      {tabBar}
    </div>
  );
}

export function PlainFrame({ children }: { children: React.ReactNode }) {
  return <FrameShell>{children}</FrameShell>;
}
