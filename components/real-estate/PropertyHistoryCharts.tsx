"use client";

import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import type { PropertyValueEquityPoint } from "@/lib/real-estate-history";
import { axisMoney, axisMonth, PerformanceTooltip } from "./PerformanceTooltip";
import s from "./detail.module.css";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const series = [
  { key: "currentMarketValue", label: "Current Value", color: "hsl(var(--chart-value))" },
  { key: "remainingMortgageBalance", label: "Mortgage Balance", color: "hsl(var(--chart-mortgage))" },
  { key: "equity", label: "Equity", color: "hsl(var(--chart-equity))" }
] as const;

const height = 256;
const top = 18;
const bottom = height - 28;
const left = 58;
const right = 12;

function ValueHistoryPlot({ points }: { points: PropertyValueEquityPoint[] }) {
  const plot = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const detailId = useId();
  const [width, setWidth] = useState(640);
  const [activeIndex, setActiveIndex] = useState<number>();
  const [focusIndex, setFocusIndex] = useState(points.length - 1);

  useEffect(() => {
    if (!plot.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(left + right + 1, entry.contentRect.width)));
    observer.observe(plot.current);
    return () => observer.disconnect();
  }, []);

  const values = points.flatMap(point => series.map(item => point[item.key]));
  const maximum = Math.max(0, ...values);
  const minimum = Math.min(0, ...values);
  const span = Math.max(1, maximum - minimum);
  const magnitude = 10 ** Math.floor(Math.log10(span / 4));
  const step = ([1, 2, 5, 10].find(value => value * magnitude >= span / 4) ?? 10) * magnitude;
  const low = Math.floor(minimum / step) * step;
  const high = Math.max(low + step, Math.ceil(maximum / step) * step);
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, index) => low + index * step);
  const plotWidth = width - left - right;
  const x = (index: number) => left + (points.length === 1 ? plotWidth / 2 : index * plotWidth / (points.length - 1));
  const y = (value: number) => top + (high - value) * (bottom - top) / (high - low);
  const monthIndices = points.flatMap((point, index) =>
    index === 0 || point.date.slice(0, 7) !== points[index - 1].date.slice(0, 7) ? [index] : []
  );
  let lastLabel = -Infinity;
  const visibleLabels = monthIndices.filter(index => {
    if (x(index) - lastLabel < 36) return false;
    lastLabel = x(index);
    return true;
  });
  const active = activeIndex === undefined ? undefined : points[activeIndex];

  function scrubValueHistory(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "touch" || !event.isPrimary || !touchStart.current) return;

    const surface = event.currentTarget;
    if (!surface.hasPointerCapture(event.pointerId)) {
      const dx = Math.abs(event.clientX - touchStart.current.x);
      const dy = Math.abs(event.clientY - touchStart.current.y);
      if (dx <= Math.max(4, dy)) return;
      surface.setPointerCapture(event.pointerId);
    }

    const bounds = surface.getBoundingClientRect();
    const position = (event.clientX - bounds.left) * width / bounds.width;
    const index = Math.round((position - left) / plotWidth * (points.length - 1));
    setActiveIndex(Math.max(0, Math.min(points.length - 1, index)));
  }

  return <div className={s.valuePlot} ref={plot}
    onPointerMove={scrubValueHistory}
    onPointerUp={event => { if (event.isPrimary) touchStart.current = null; }}
    onPointerCancel={event => { if (event.isPrimary) touchStart.current = null; }}
    onPointerLeave={event => { if (event.pointerType !== "touch") setActiveIndex(undefined); }}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setActiveIndex(undefined); }}>
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img" aria-label="Property value, mortgage and equity history">
      <defs>
        {series.map(item => <linearGradient key={item.key} id={detailId + item.key} x2="0" y2="1">
          <stop offset="0%" stopColor={item.color} stopOpacity={0.22}/>
          <stop offset="100%" stopColor={item.color} stopOpacity={0.025}/>
        </linearGradient>)}
      </defs>
      {ticks.map(value => <g key={value}>
        <line x1={left} x2={width - right} y1={y(value)} y2={y(value)} stroke="hsl(var(--border))" strokeDasharray="3 3"/>
        <text x={left - 8} y={y(value) + 4} textAnchor="end">{axisMoney.format(value)}</text>
      </g>)}
      {visibleLabels.map(index => <text key={points[index].date} x={x(index)} y={height - 7} textAnchor="middle">
        {axisMonth(points[index].date)}
      </text>)}
      {series.map(item => {
        const coordinates = points.map((point, index) => `${x(index)},${y(point[item.key])}`).join(" ");
        return <g key={item.key}>
          {points.length > 1 && <polygon points={`${x(0)},${y(0)} ${coordinates} ${x(points.length - 1)},${y(0)}`}
            fill={`url(#${detailId}${item.key})`}/>}
          <polyline points={coordinates} fill="none" stroke={item.color} strokeWidth={2.5} strokeLinejoin="round"/>
          {points.map((point, index) => <circle key={point.date} cx={x(index)} cy={y(point[item.key])} r={index === activeIndex ? 5 : 3}
            stroke={item.color} strokeWidth={2} fill={index === activeIndex ? item.color : "hsl(var(--card))"}/>)}
        </g>;
      })}
      {active && activeIndex !== undefined && <line aria-hidden="true"
        x1={x(activeIndex)} x2={x(activeIndex)} y1={top} y2={bottom}
        stroke="hsl(var(--muted-foreground))" strokeDasharray="4 3"/>}
    </svg>
    {points.map((point, index) => {
      const start = index === 0 ? left - 10 : (x(index - 1) + x(index)) / 2;
      const end = index === points.length - 1 ? width : (x(index) + x(index + 1)) / 2;
      return <button key={point.date} type="button" className={s.valuePoint}
        data-history-point={index} tabIndex={index === focusIndex ? 0 : -1}
        style={{ insetInlineStart: `${start / width * 100}%`, width: `${(end - start) / width * 100}%` }}
        aria-label={`Value, mortgage and equity on ${point.date}`}
        aria-describedby={index === activeIndex ? detailId : undefined}
        onPointerDown={event => {
          if (event.pointerType === "touch" && event.isPrimary) {
            touchStart.current = { x: event.clientX, y: event.clientY };
          }
        }}
        onFocus={() => { setFocusIndex(index); setActiveIndex(index); }}
        onPointerEnter={event => { if (event.pointerType !== "touch") setActiveIndex(index); }}
        onClick={() => setActiveIndex(index)} onKeyDown={event => {
          if (event.key === "Escape") { setActiveIndex(undefined); return; }
          const next = event.key === "ArrowLeft" ? index - 1 : event.key === "ArrowRight" ? index + 1 : null;
          if (next === null) return;
          event.preventDefault();
          plot.current?.querySelector<HTMLButtonElement>(`[data-history-point="${next}"]`)?.focus();
        }}/>;
    })}
    {active && activeIndex !== undefined && <PerformanceTooltip id={detailId} title={active.date} width={width} height={height}
      x={x(activeIndex)} y={y(active.currentMarketValue)} clearance={6} dockInside
      rows={series.map(item => ({ label: item.label, color: item.color, value: money.format(active[item.key]) }))}/>}
  </div>;
}

export function PropertyValueEquityChart({ points, year }: { points: PropertyValueEquityPoint[]; year: string }) {
  return <article className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-7">
    <h3 className="mb-4 text-xl font-semibold tracking-tight">Value, Mortgage & Equity</h3>
    {points.length > 0 ? <>
      <ValueHistoryPlot points={points}/>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-muted-foreground">
        {series.map(item => <span key={item.key} className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }}/>
          {item.label}
        </span>)}
      </div>
    </> : <div className="flex h-64 items-center justify-center rounded-md bg-secondary text-sm font-semibold text-muted-foreground">
      No value history for {year}.
    </div>}
  </article>;
}
