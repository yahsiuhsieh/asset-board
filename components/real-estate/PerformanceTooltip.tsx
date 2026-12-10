"use client";

import { useLayoutEffect, useRef } from "react";
import s from "./detail.module.css";

export const axisMoney = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1
});

const monthNames = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

export function axisMonth(date: string) {
  return monthNames.format(new Date(date.slice(0, 7) + "-01T12:00:00Z"));
}

export interface PerformanceRow {
  label: string;
  value: string;
  color: string;
}

interface TooltipProps {
  id?: string;
  title: string;
  rows: PerformanceRow[];
  x: number;
  y: number;
  width: number;
  height: number;
  clearance: number;
  centerVertically?: boolean;
  dockInside?: boolean;
}

export function PerformanceTooltip({ id, title, rows, x, y, width, height, clearance, centerVertically = false, dockInside = false }: TooltipProps) {
  const card = useRef<HTMLDivElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const gap = clearance + 10;
    const right = x + gap;
    const left = x - gap - el.offsetWidth;
    const dock = right + el.offsetWidth > width && left < 0;
    const targetX = dock ? Math.max(0, (width - el.offsetWidth) / 2) : right + el.offsetWidth <= width ? right : left;
    const offsetY = centerVertically ? el.offsetHeight / 2 : 20;
    const targetY = dock
      ? dockInside ? Math.max(0, height - el.offsetHeight) : -el.offsetHeight - 6
      : Math.max(0, Math.min(height - el.offsetHeight, y - offsetY));
    const transform = (a: number, b: number) => `translate(${a}px, ${b}px)`;
    const previous = last.current;
    el.style.transform = transform(targetX, targetY);
    last.current = { x: targetX, y: targetY };

    if (!previous || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // On a side change, approach from the outside instead of crossing the active column.
    const sameSide = !dock && (targetX >= right ? previous.x >= right : previous.x <= left) && previous.y >= 0;
    const fromX = sameSide ? previous.x : Math.max(0, Math.min(width - el.offsetWidth, targetX + (targetX >= right ? 6 : -6)));
    const animation = el.animate([
      { transform: transform(fromX, sameSide ? previous.y : targetY) },
      { transform: transform(targetX, targetY) }
    ], { duration: 160, easing: "ease-out" });
    return () => animation.cancel();
  }, [x, y, width, height, clearance, centerVertically, dockInside, title]);

  return <div ref={card} id={id} role="tooltip" className={s.readout}>
    <strong>{title}</strong>
    <dl>{rows.map(row => <div key={row.label}>
      <dt><i style={{ background: row.color }} />{row.label}</dt>
      <dd style={{ color: row.color }}>{row.value}</dd>
    </div>)}</dl>
  </div>;
}
