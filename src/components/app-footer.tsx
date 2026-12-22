import Link from "next/link";
import { DISCLAIMER } from "@/lib/legal";

export function AppFooter() {
  return (
    <footer className="mt-auto border-t border-line side-note px-5 pb-2 pt-4 text-center">
      {DISCLAIMER}
      <nav aria-label="Legal and help" className="flex justify-center gap-2">
        <Link className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 underline" href="/privacy">Privacy</Link>
        <Link className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 underline" href="/terms">Terms</Link>
        <Link className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 underline" href="/glossary">Glossary</Link>
      </nav>
    </footer>
  );
}
