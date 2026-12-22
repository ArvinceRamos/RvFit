"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icon";
import { isActiveSection, signedInNavItems } from "@/lib/nav";

function useLinks() {
  const pathname = usePathname();
  return signedInNavItems.map((item) => ({ ...item, active: isActiveSection(pathname, item) }));
}

// The five signed-in sections (src/lib/nav.ts). From 768px they sit in one row in the header, with Me at the
// right edge. On phones the header has only the logo, and SignedInTabBar shows the sections at the bottom.
export function SignedInNav() {
  const links = useLinks();

  return (
    <nav aria-label="Main" className="hidden min-w-0 flex-1 items-center gap-1 whitespace-nowrap md:flex">
      {links.map((item) => (
        <Link aria-current={item.active ? "page" : undefined} className="btn-ghost !gap-1.5 !px-3 last:ml-auto" href={item.href} key={item.href}>
          <Icon className="size-4" name={item.icon} />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

// Phones only. It sits outside the header: the header's glass would otherwise pin a fixed bar to itself.
export function SignedInTabBar() {
  const links = useLinks();
  return (
    <nav aria-label="Main" className="tab-bar md:hidden">
      {links.map((item) => (
        <Link aria-current={item.active ? "page" : undefined} className="tab-link" href={item.href} key={item.href}>
          <span className="tab-icon"><Icon className="size-5" name={item.icon} /></span>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
