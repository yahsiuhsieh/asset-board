"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { getCurrentMonth } from "@/lib/real-estate-expenses";
import s from "./detail.module.css";

const monthNames = Array.from({ length: 12 }, (_, index) =>
  new Date(2020, index, 1).toLocaleDateString("en-US", { month: "long" })
);

export function ReviewMonthSelector({ reviewMonth, onReviewMonthChange, label = "Review month" }: {
  label?: string;
  reviewMonth: string;
  onReviewMonthChange: (month: string) => void;
}) {
  const [year, month] = reviewMonth.split("-").map(Number);
  const [viewYear, setViewYear] = useState(year);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function select(value: string) {
    onReviewMonthChange(value);
    close();
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
    let next = index;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = 11;
    else if (event.key in offsets) next += offsets[event.key];
    else return;
    event.preventDefault();
    if (next < 0 || next > 11) {
      const nextYear = viewYear + (next < 0 ? -1 : 1);
      if (nextYear < 1 || nextYear > 9999) return;
      setViewYear(nextYear);
    }
    root.current?.querySelectorAll<HTMLButtonElement>("[data-month-option]")[(next + 12) % 12]?.focus();
  }

  return <div className={s.monthPicker} ref={root} onBlur={e => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  }} onKeyDown={e => { if (open && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } }}>
    <button type="button" className={s.monthTrigger} ref={trigger} aria-label={`${label}, ${monthNames[month-1]} ${year}`}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
      onClick={() => { setViewYear(year); setOpen(!open); }}>
      <CalendarDays size={17}/>{monthNames[month-1]} {year}<ChevronDown size={14} aria-hidden="true"/>
    </button>
    {open && <div role="dialog" aria-label={"Choose " + label.toLowerCase()} id={panelId} className={s.monthPopover}>
      <div className={s.pickerYear}>
        <button type="button" aria-label="Previous year" disabled={viewYear <= 1} onClick={() => setViewYear(viewYear - 1)}><ChevronLeft size={17}/></button>
        {label === "Review month" ? <strong aria-live="polite">{viewYear}</strong> :
          <input key={viewYear} aria-label="Calendar year" type="text" inputMode="numeric" maxLength={4} defaultValue={viewYear}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
            onBlur={e => {
              const n = Number(e.currentTarget.value);
              if (Number.isInteger(n) && n >= 1 && n <= 9999) setViewYear(n);
              else e.currentTarget.value = String(viewYear);
            }}/>}
        <button type="button" aria-label="Next year" disabled={viewYear >= 9999} onClick={() => setViewYear(viewYear + 1)}><ChevronRight size={17}/></button>
      </div>
      <div className={s.pickerMonths}>{monthNames.map((name, i) => {
        const selected = year === viewYear && month === i + 1;
        return <button type="button" key={name} data-month-option="" aria-pressed={selected} aria-label={`${name} ${viewYear}`}
          onKeyDown={e => navigate(e, i)} onClick={() => select(String(viewYear).padStart(4,"0") + "-" + String(i + 1).padStart(2,"0"))}>
          {name.slice(0,3)}{selected && <Check size={13} aria-hidden="true"/>}
        </button>;
      })}</div>
      <button type="button" className={s.thisMonth} onClick={() => select(getCurrentMonth())}>This month</button>
    </div>}
  </div>;
}
