import Link from "next/link";
import { Icon } from "@/components/icon";

// The way back at the top of an inner page. 44 px to tap; the arrow lines up with the title's left edge.
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link className="-ml-1 inline-flex min-h-11 items-center gap-1 font-semibold text-muted hover:text-ink" href={href}>
      <Icon className="size-5" name="chevron-left" />
      {children}
    </Link>
  );
}
