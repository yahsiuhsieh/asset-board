"use client";

import { CalendarDays, Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ReviewMonthSelector } from "./ReviewMonthSelector";
import d from "./detail.module.css";
import s from "./settings.module.css";

function FieldPopover({label, value, icon, children, onOpen}: {
  label: string; value: string; icon?: ReactNode; onOpen?: () => void;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLButtonElement>('[data-initial="true"]')?.focus({preventScroll:true});
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus({preventScroll:true});
  }
  return <div className={s.fieldPicker} ref={root}
    onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    onKeyDown={e => { if (open && e.key === "Escape") { e.preventDefault(); close(); } }}>
    <span className={s.fieldLabel}>{label}</span>
    <button type="button" ref={trigger} className={d.monthTrigger + " " + s.fieldButton} aria-expanded={open}
      aria-controls={open ? id : undefined} aria-haspopup="dialog" aria-label={label + ", " + value}
      onClick={() => { if (!open) onOpen?.(); setOpen(!open); }}>
      <span>{icon}{value}</span><ChevronDown size={14}/>
    </button>
    {open && <div className={d.monthPopover + " " + s.fieldPopup} id={id} role="dialog" aria-label={label}>{children(close)}</div>}
  </div>;
}

export function ChoiceField({ label, name, initial, options, placeholder = "Choose an option" }: {
  label: string; name: string; initial: string;
  options: { label: string; value: string }[]; placeholder?: string;
}) {
  const [value, setValue] = useState(initial);
  const selected = options.find(option => option.value === value);
  return <div>
    <input type="hidden" name={name} value={selected?.value ?? ""}/>
    <FieldPopover label={label} value={selected?.label ?? placeholder}>{close =>
      <div className={s.options}>{options.map((option, index) =>
        <button key={option.value} data-initial={selected ? value === option.value : index === 0}
          type="button" aria-pressed={value === option.value}
          onKeyDown={event => {
            const next = { ArrowDown: (index + 1) % options.length,
              ArrowUp: (index + options.length - 1) % options.length,
              Home: 0, End: options.length - 1 }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
          }}
          onClick={() => { setValue(option.value); close(); }}>
          {option.label}{value === option.value && <Check size={15} aria-hidden="true"/>}
        </button>)}</div>}
    </FieldPopover>
  </div>;
}

export function RentalStatusField({ initial }: { initial: "rented" | "vacant" }) {
  return <ChoiceField label="Rental status" name="rentalStatus" initial={initial}
    options={[{ label: "Rented", value: "rented" }, { label: "Vacant", value: "vacant" }]}/>;
}

const pad = (n: number) => String(n).padStart(2,"0");
const dateLabel = new Intl.DateTimeFormat("en-US", { year:"numeric", month:"short", day:"numeric", timeZone:"UTC" });

function toDate(value: string) { return new Date(value + "T12:00:00Z"); }

export function PurchaseDateField({ initial }: { initial: string | null }) {
  const [value, setValue] = useState(initial?.slice(0,10) || "");
  const now = new Date();
  const today = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  const [month, setMonth] = useState((value || today).slice(0,7));
  const first = toDate(month + "-01");
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const days = useRef<HTMLDivElement>(null);
  const focusDate = useRef<string | null>(null);
  useEffect(() => {
    if (focusDate.current) {
      days.current?.querySelector<HTMLButtonElement>('[data-date="' + focusDate.current + '"]')?.focus();
      focusDate.current = null;
    }
  }, [month]);
  return <div><input type="hidden" name="purchasedAt" value={value}/>
    <FieldPopover label="Purchase date" value={value ? dateLabel.format(toDate(value)) : "Choose date"} icon={<CalendarDays size={16}/>}
      onOpen={() => setMonth((value || today).slice(0,7))}>{close => <>
        <ReviewMonthSelector label="Calendar month" reviewMonth={month} onReviewMonthChange={setMonth}/>
        <div className={s.days} ref={days}>
          {["Su","Mo","Tu","We","Th","Fr","Sa"].map(name=><span key={name}>{name}</span>)}
          {Array.from({length:last.getUTCDate()}, (_, i) => {
            const date = month + "-" + pad(i + 1);
            return <button key={date} type="button" data-date={date} data-initial={date === (value || today)}
              style={i === 0 ? {gridColumnStart:first.getUTCDay()+1} : undefined} aria-pressed={date === value}
              aria-label={dateLabel.format(toDate(date))}
              onKeyDown={e => {
                const offsets: Record<string,number> = { ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7 };
                if (!(e.key in offsets)) return;
                e.preventDefault();
                const target = toDate(date);
                target.setUTCDate(target.getUTCDate() + offsets[e.key]);
                if (target.getUTCFullYear() < 1 || target.getUTCFullYear() > 9999) return;
                const next = target.toISOString().slice(0,10);
                if (next.slice(0,7) === month) days.current?.querySelector<HTMLButtonElement>('[data-date="' + next + '"]')?.focus();
                else { focusDate.current = next; setMonth(next.slice(0,7)); }
              }}
              onClick={() => { setValue(date); close(); }}>{i + 1}</button>;
          })}
        </div>
        <div className={s.dateActions}><button type="button" onClick={() => { setValue(""); close(); }}>Clear</button>
          <button type="button" onClick={() => { setValue(today); close(); }}>Today</button></div>
      </>}</FieldPopover></div>;
}
