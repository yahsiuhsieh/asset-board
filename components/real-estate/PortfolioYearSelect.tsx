"use client";

import { Check, ChevronDown } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import s from "./portfolio.module.css";

export function PortfolioYearSelect({ year, years, parameter = "annualReportYear" }: {
  year: string;
  years: string[];
  parameter?: "annualReportYear" | "performanceYear" | "year";
}) {
  const ytd = parameter === "annualReportYear";
  const pathname = usePathname();
  const router = useRouter();
  const search = useSearchParams();
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function closeMenu() {
    setOpen(false);
    trigger.current?.focus();
  }

  function selectYear(value: string) {
    closeMenu();
    if (value === year) return;
    const params = new URLSearchParams(search);
    params.set(parameter, value);
    if (parameter === "year") params.delete("throughMonth");
    router.replace(`${pathname}?${params}`, { scroll: false });
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowDown": next = (index + 1) % years.length; break;
      case "ArrowUp": next = (index + years.length - 1) % years.length; break;
      case "Home": next = 0; break;
      case "End": next = years.length - 1; break;
      case "Escape": event.preventDefault(); closeMenu(); return;
      default: return;
    }
    event.preventDefault();
    root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')[next]?.focus();
  }

  const period = <>{!ytd && "Year "}{year}{ytd && <> <span className={s.periodLabel}>YTD</span></>}</>;
  if (years.length < 2) return <span className={s.fixedYear}>{period}</span>;

  return (
    <div className={s.yearPicker} ref={root} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <button type="button" ref={trigger} className={s.yearTrigger}
        aria-label={`${parameter === "year" ? "Report year" : "Property performance year"}, ${year}${ytd ? " YTD" : ""}`} aria-haspopup="menu"
        aria-expanded={open} aria-controls={open ? menuId : undefined}
        onClick={() => setOpen(!open)} onKeyDown={event => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}>
        {period}<ChevronDown aria-hidden="true" size={14} />
      </button>
      {open && <div id={menuId} role="menu" aria-label={parameter === "year" ? "Report year" : "Property performance year"} className={s.yearMenu}>
        {years.map((option, index) => (
          <button type="button" key={option} role="menuitemradio" tabIndex={-1}
            aria-checked={option === year} onClick={() => selectYear(option)}
            onKeyDown={event => navigate(event, index)}>
            {option}{option === year && <Check aria-hidden="true" size={15} />}
          </button>
        ))}
      </div>}
    </div>
  );
}
