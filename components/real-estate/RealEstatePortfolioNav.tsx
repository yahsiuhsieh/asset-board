"use client";

import Link, { useLinkStatus } from "next/link";
import s from "./portfolio.module.css";

function PendingLinkIndicator() {
  const { pending } = useLinkStatus();
  return pending ? <span className={s.pendingLink} role="status" aria-label="Loading"/> : null;
}

const links = [
  { href: "/", label: "Overview" },
  { href: "/real-estate", label: "Portfolio" },
  { href: "/real-estate/annual-report", label: "Reports" },
  { href: "/real-estate/rules", label: "Rules" }
] as const;

export function RealEstatePortfolioNav({ pathname, reportYear }: {
  pathname: string;
  reportYear?: string | null;
}) {
  // Property details, settings and bank connections are nested under Portfolio.
  const active = links.find(link => link.href === pathname)?.href ??
    (pathname.startsWith("/real-estate/") ? "/real-estate" : null);

  return (
    <nav aria-label="Main navigation" className="flex max-w-full gap-1">
      {links.map(({ href, label }) => (
        <Link key={href}
          aria-label={label}
          className="relative inline-flex items-center px-3 text-sm font-semibold transition-colors hover:bg-secondary"
          href={href === "/real-estate/annual-report" && reportYear ? { pathname: href, query: { year: reportYear } } : href}
          aria-current={href === active ? "page" : undefined}>
          {label}<PendingLinkIndicator/>
        </Link>
      ))}
    </nav>
  );
}
