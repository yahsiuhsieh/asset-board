"use client";

import Link from "next/link";
import { useRouter, useSearchParams, useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { ArrowLeft, CalendarCheck2, ChartNoAxesCombined, Landmark } from "lucide-react";
import s from "./detail.module.css";
import { NavigationIcon } from "./NavigationIcon";

const pages = [
  { id: "performance", label: "Performance", icon: ChartNoAxesCombined },
  { id: "monthly-review", label: "Monthly Review", icon: CalendarCheck2 },
  { id: "financial-details", label: "Financial Details", icon: Landmark }
] as const;
export type PropertySection = typeof pages[number]["id"];

let lastPage: { assetId: string; section: PropertySection } | undefined;

export function usePropertySection(): PropertySection {
  const segment = useSelectedLayoutSegment();
  return segment === "monthly-review" || segment === "financial-details" ? segment : "performance";
}

export function PropertyBreadcrumb({ defaultYear }: { defaultYear: string }) {
  const section = usePropertySection();
  const current = pages.find(page => page.id === section)!;
  const year = useSearchParams().get("annualReportYear");
  const annualReportYear = year && /^[1-9]\d{3}$/.test(year) ? year : defaultYear;
  return <div className={s.crumb}>
    <Link href={{ pathname: "/real-estate", query: { annualReportYear } }}><ArrowLeft size={15}/> Property portfolio</Link>
    <span aria-hidden="true">/</span><span aria-current="page">{current.label}</span>
  </div>;
}

export function PropertyPageTitle({ name }: { name: string }) {
  const section = usePropertySection();
  const current = pages.find(page => page.id === section)!;
  return <h1>{name}<span className="sr-only"> — {current.label}</span></h1>;
}

export function PropertyPageNav({ assetId }: { assetId: string }) {
  const section = usePropertySection();
  const nav = useRef<HTMLElement>(null);
  const search = useSearchParams();
  const router = useRouter();
  const root = "/real-estate/" + encodeURIComponent(assetId);

  // Bookmarks and older monthly-review emails used a fragment on the performance page.
  useEffect(() => {
    if (section !== "performance") return;
    function followBookmark() {
      const target = location.hash.slice(1);
      if (target === "monthly-review" || target === "financial-details") {
        router.replace(root + "/" + target + location.search);
      }
    }
    followBookmark();
    window.addEventListener("hashchange", followBookmark);
    return () => window.removeEventListener("hashchange", followBookmark);
  }, [section, root, router]);

  useLayoutEffect(() => {
    const current = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
    const previous = lastPage?.assetId === assetId && nav.current?.querySelector<HTMLElement>('[data-section="' + lastPage.section + '"]');
    lastPage = { assetId, section };
    const line = current?.querySelector("i");
    if (line && current && previous && previous !== current && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const from = previous.getBoundingClientRect(), to = current.getBoundingClientRect();
      line.animate([
        { transform: `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})` },
        { transform: "none" }
      ], { duration: 200, easing: "ease-out" });
    }
  }, [assetId, section]);

  return <nav ref={nav} className={s.tabs} aria-label="Property pages">
    {pages.map(({ id, label, icon: Icon }) => <Link key={id} data-section={id}
      href={{ pathname: id === "performance" ? root : root + "/" + id, query: Object.fromEntries(search) }}
      aria-current={section === id ? "page" : undefined}>
      <NavigationIcon><Icon size={17} aria-hidden="true"/></NavigationIcon>{label}{section === id && <i aria-hidden="true"/>}
    </Link>)}
  </nav>;
}
