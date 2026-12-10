"use client";

import { Info } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import s from "./financial.module.css";

export function FinancialMetricLabel({ label, buttonText = label, hasBenchmark = false, children }: { label: string; buttonText?: string; hasBenchmark?: boolean; children: ReactNode }) {
  const id = useId();
  const tip = useRef<HTMLDivElement>(null);
  const icon = useRef<SVGSVGElement>(null);
  const pinned = useRef(false);

  const [open, setOpen] = useState(false);

  const place = useCallback(() => {
    const popup = tip.current;
    if (!popup || !icon.current) return;
    const anchor = icon.current.getBoundingClientRect();
    const trigger = icon.current.closest("button")!.getBoundingClientRect();
    const viewport = document.documentElement;
    const gap = 8;
    const rightSpace = viewport.clientWidth - anchor.right - 2 * gap;
    const leftSpace = trigger.left - 2 * gap;
    // Keep side placements wide enough to read the benchmark descriptions.
    const minSideWidth = hasBenchmark ? 240 : 128;
    const side = rightSpace >= minSideWidth ? "right" : leftSpace >= minSideWidth ? "left" : null;
    if (side) popup.style.setProperty("--tip-space", (side === "right" ? rightSpace : leftSpace) + "px");
    else popup.style.removeProperty("--tip-space");

    const { width, height } = popup.getBoundingClientRect();
    let left = anchor.right + gap;
    let top = anchor.top + (anchor.height - height) / 2;
    if (side === "left") left = trigger.left - gap - width;
    if (!side) {
      left = anchor.left + (anchor.width - width) / 2;
      top = trigger.bottom + gap;
      if (top + height > viewport.clientHeight - gap && trigger.top > viewport.clientHeight - trigger.bottom) {
        top = trigger.top - gap - height;
      }
    }
    popup.style.left = Math.max(gap, Math.min(left, viewport.clientWidth - width - gap)) + "px";
    popup.style.top = Math.max(gap, Math.min(top, viewport.clientHeight - height - gap)) + "px";
  }, [hasBenchmark]);

  function show() {
    tip.current?.showPopover();
    place();
  }

  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, { passive: true, capture: true });
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  return <div className={s.help}
    onPointerLeave={e => { if (e.pointerType === "mouse" && !pinned.current) tip.current?.hidePopover(); }}>
    <button type="button" aria-label={label + " info"} aria-describedby={id}
      onPointerEnter={e => { if (e.pointerType === "mouse") show(); }}
      onFocus={e => { if (e.currentTarget.matches(":focus-visible")) show(); }}
      onBlur={() => tip.current?.hidePopover()}
      onClick={() => {
        if (pinned.current) tip.current?.hidePopover();
        else { show(); pinned.current = true; }
      }}>
      {buttonText}<Info ref={icon} size={13} aria-hidden="true"/>
    </button>
    <div className={s.tip} popover="auto" ref={tip} role="tooltip" id={id}
      onToggle={e => {
        setOpen(e.newState === "open");
        if (e.newState === "closed") pinned.current = false;
      }}>
      {children}
    </div>
  </div>;
}
