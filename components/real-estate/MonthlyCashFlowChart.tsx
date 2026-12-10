"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { expenseCategoryLabels } from "@/lib/real-estate-expenses";
import { monthlyExpenseCategoryKeys, type MonthlyCashFlowPoint } from "@/lib/real-estate-history";
import { axisMoney, axisMonth, PerformanceTooltip } from "./PerformanceTooltip";
import s from "./detail.module.css";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (amount: number) => dollars.format(amount);
const signed = (amount: number) => amount === 0 ? "$0" : (amount > 0 ? "+" : "−") + money(Math.abs(amount));
const tone = (amount: number) => amount > 0 ? "var(--gain)" : amount < 0 ? "var(--loss)" : "var(--ink)";
const outflow = (p: MonthlyCashFlowPoint) => p.mortgage + p.operating.total;
const label = (month: string, long = false) => new Date(month + "-01T12:00:00Z").toLocaleDateString("en-US", {
  month: long ? "long" : "short", year: "numeric", timeZone: "UTC"
});
function monthNumber(date: string) {
  const [year, month] = date.split("-").map(Number);
  return year * 12 + month - 1;
}
function Breakdown({ title, entries, total, income = false }: {
  title: string; entries: [string, number][]; total: number; income?: boolean;
}) {
  return <section className={s.breakdown}>
    <div className={s.spread}><h4>{title}</h4><b style={{ color: tone(income ? total : -total) }}>{signed(income ? total : -total || 0)}</b></div>
    {entries.length ? entries.map(([name, amount]) => <div key={name} className={s.category}>
      <span>{name}</span><span className={s.track}><i style={{ width: (total ? amount / total * 100 : 0) + "%", background: income ? "var(--income-active)" : "var(--expense-active)" }} /></span>
      <span>{money(amount)}</span>
    </div>) : <p className={s.muted}>No expenses this month.</p>}
  </section>;
}

export function MonthlyCashFlowChart({ points, year }: { points: MonthlyCashFlowPoint[]; year: string }) {
  const chart = useRef<HTMLDivElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const id = useId().replace(/:/g, "");
  const [viewport, setViewport] = useState(720);
  const scroller = useRef<HTMLDivElement>(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [selectedDate, setSelected] = useState(points.at(-1)?.date);
  const [previewDate, setPreview] = useState<string>();
  const selected = points.find(p => p.date === selectedDate) ?? points.at(-1);
  useEffect(() => {
    if (!chart.current) return;
    const observer = new ResizeObserver(([entry]) => setViewport(Math.max(1, entry.contentRect.width)));
    observer.observe(chart.current);
    return () => observer.disconnect();
  }, []);
  const compact = viewport < 560;
  const axisWidth = compact ? 48 : 58;
  const plotViewport = Math.max(1, viewport - axisWidth);
  const width = compact ? Math.max(plotViewport * 2, 12 * 42) : plotViewport;
  const dates = Array.from({ length: 12 }, (_, i) => year + "-" + String(i + 1).padStart(2, "0"));
  const byDate = new Map(points.map(p => [p.date, p]));
  const entries = dates.map(date => byDate.get(date));
  const preview = previewDate && dates.includes(previewDate) ? byDate.get(previewDate) : undefined;
  const activeDate = preview?.date ?? selected?.date;
  const activeIndex = dates.indexOf(activeDate ?? "");
  const maxIncome = Math.max(0, ...points.map(p => p.rent));
  const maxExpenses = Math.max(0, ...points.map(outflow));
  const peak = Math.max(1, maxIncome, maxExpenses);
  const magnitude = 10 ** Math.floor(Math.log10(peak / 3));
  const interval = ([1, 2, 5, 10].find(v => v * magnitude >= peak / 3) ?? 10) * magnitude;
  const high = Math.max(interval, Math.ceil(maxIncome / interval) * interval);
  const low = Math.max(interval, Math.ceil(maxExpenses / interval) * interval);
  const height = compact ? 285 : 338;
  const top = 16, bottom = height - 30;
  const step = (width - 5) / dates.length;
  const x = (i: number) => step * (i + .5);
  const y = (v: number) => top + (high - v) / (high + low) * (bottom - top);
  const barWidth = Math.min(52, step * .58);
  const path = entries.map((p, i) => p ? (i && entries[i-1] ? "L" : "M") + x(i) + "," + y(p.value) : "").join(" ");
  const cursorX = useRef<number | null>(null);
  const activeX = activeIndex >= 0 ? x(activeIndex) : null;
  const plot = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const marker = dot.current;
    if (!marker || activeX == null) { cursorX.current = null; return; }
    const from = cursorX.current ?? activeX;
    const start = performance.now();
    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches && from !== activeX;
    const vertices = Array.from(plot.current?.querySelectorAll<SVGRectElement>("[data-month]") ?? [], hit => ({
      px: Number(hit.getAttribute("x")) + Number(hit.getAttribute("width")) / 2,
      py: Number(hit.dataset.netY),
      index: monthNumber(hit.dataset.month!)
    }));
    let frame = 0;
    const draw = (now: number) => {
      const t = animate ? Math.min(1, (now - start) / 175) : 1;
      const px = from + (activeX - from) * (1 - (1-t)**3);
      const next = vertices.findIndex(v => v.px >= px - .0001);
      const b = vertices[next] ?? vertices.at(-1);
      if (!b) return;
      const a = vertices[next - 1];
      const connected = a && b.index === a.index + 1;
      const ratio = connected ? Math.max(0, Math.min(1,(px-a.px)/(b.px-a.px))) : 1;
      marker.setAttribute("cx", String(connected ? px : b.px));
      marker.setAttribute("cy", String(a ? a.py + (b.py-a.py)*ratio : b.py));
      cursorX.current = px;
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [path, activeX]);

  const latestMonth = points.at(-1)?.date;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !latestMonth) return;
    const index = Number(latestMonth.slice(5)) - 1;
    el.scrollLeft = Math.max(0, (index + 1) * step - el.clientWidth);
    setScrollLeft(el.scrollLeft);
  }, [step, latestMonth]);

  function keyDown(event: KeyboardEvent<SVGRectElement>, date: string) {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelected(date); return; }
    if (event.key === "Escape") { setPreview(undefined); return; }
    const direction = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!direction) return;
    event.preventDefault();
    const next = points[points.findIndex(p => p.date === date) + direction]?.date;
    if (!next) return;
    chart.current?.querySelector<SVGRectElement>('[data-month="' + next + '"]')?.focus();
  }
  const ticks = Array.from({length: Math.round((high+low)/interval)+1}, (_, i) => high - i*interval);
  const expenses: [string, number][] = selected ? monthlyExpenseCategoryKeys
    .filter(k => selected.operating[k] > 0).map(k => [expenseCategoryLabels[k], selected.operating[k]]) : [];
  if (selected?.mortgage) expenses.push(["Mortgage payment", selected.mortgage]);
  expenses.sort((a,b) => b[1]-a[1]);
  return <article className={s.panel} ref={chart}>
    <h3>Monthly net cash flow</h3>
    {selected ? <>
      <div className={s.legend}><span><i/>Rent income</span><span><i/>Expenses</span><span><i/>Net cash flow</span></div>
      <div className={s.chartDock}><div className={s.chartSurface}>
        {preview && x(activeIndex) >= scrollLeft && x(activeIndex) <= scrollLeft + plotViewport && <PerformanceTooltip id={id+"-tip"} title={label(preview.date,true)}
          width={viewport} height={height} x={axisWidth+x(activeIndex)-scrollLeft} y={(top + bottom) / 2} centerVertically clearance={step / 2}
          rows={[
            { label: preview.rentEstimated ? "Estimated rent" : "Rent income", value: signed(preview.rent), color: tone(preview.rent) },
            { label: "Expenses", value: signed(-outflow(preview)), color: tone(-outflow(preview)) },
            { label: "Net cash flow", value: signed(preview.value), color: tone(preview.value) }
          ]}/>}
        <svg className={s.amountAxis} width={axisWidth} height={height} aria-label="Cash flow amount axis">
          {ticks.map(v => <text key={v} x={axisWidth-6} y={y(v)+4} textAnchor="end">{axisMoney.format(v)}</text>)}
        </svg>
        <div className={s.monthScroller} ref={scroller} onScroll={e => setScrollLeft(e.currentTarget.scrollLeft)}
          onPointerCancel={() => setPreview(undefined)}>
      <svg ref={plot} className={s.plot} style={{ width }} viewBox={`0 0 ${width} ${height}`} aria-label="Monthly cash flow history" onPointerMove={event => {
          if (event.pointerType !== "touch" && !(event.target as Element).hasAttribute("data-month")) setPreview(undefined);
        }} onPointerLeave={() => setPreview(undefined)} onBlur={e => {if (!e.currentTarget.contains(e.relatedTarget)) setPreview(undefined);}}>
        {selected && <rect className={s.monthBand} x={x(dates.indexOf(selected.date))-step*.46} y={0} width={step*.92} height={height} rx={8}/>}
        {ticks.filter(v => v !== 0).map(v => <line key={v} x1={0} x2={width-5} y1={y(v)} y2={y(v)} className={s.guide}/>)}
        {entries.map((p,i) => <g key={dates[i]}>
          {p && <><defs><clipPath id={id+i}><rect x={x(i)-barWidth/2} y={y(p.rent)} width={barWidth} height={y(-outflow(p))-y(p.rent)} rx={3}/></clipPath></defs>
            <g clipPath={`url(#${id+i})`} data-selected={selected.date===p.date}>
              <rect className={s.incomeBar} x={x(i)-barWidth/2} y={y(p.rent)} width={barWidth} height={y(0)-y(p.rent)}/>
              <rect className={s.expenseBar} x={x(i)-barWidth/2} y={y(0)} width={barWidth} height={y(-outflow(p))-y(0)}/></g></>}
          </g>)}
        <line x1={0} x2={width-5} y1={y(0)} y2={y(0)} className={s.zero}/>
        <path d={path} fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="round"/>
        <circle ref={dot} r="4.5" fill="white" stroke="var(--ink)" strokeWidth="1.5" visibility={activeIndex<0?"hidden":"visible"}/>
        {entries.map((p,i) => <g key={dates[i]} className={s.monthTarget}>
          <text x={x(i)} y={height-8} textAnchor="middle" className={selected.date===dates[i]?s.selectedLabel:undefined}>{axisMonth(dates[i])}</text>
          {p && <rect role="button" className={s.hit} tabIndex={0} data-month={p.date} data-net-y={y(p.value)} aria-label={label(p.date,true)} aria-pressed={selected.date===p.date} aria-describedby={preview?.date===p.date?id+"-tip":undefined}
          x={step*i} y={0} width={step} height={height} onFocus={() => setPreview(p.date)} onPointerEnter={e => {if(e.pointerType!=="touch")setPreview(p.date);}}
          onKeyDown={e=>keyDown(e,p.date)} onClick={()=>{setSelected(p.date);setPreview(p.date);}}/>}</g>)}
      </svg></div></div></div>
      <div key={selected.date} className={s.month} aria-live="polite"><div className={s.spread}><h3>{label(selected.date,true)}</h3><span>Net cash flow <b style={{ color: tone(selected.value) }}>{signed(selected.value)}</b></span></div>
        <Breakdown title="Income" income entries={[[selected.rentEstimated?"Estimated rent":"Rent income",selected.rent]]} total={selected.rent}/>
        <Breakdown title="Expenses" entries={expenses} total={outflow(selected)}/></div>
    </> : <p>No cash flow history for {year}.</p>}
  </article>;
}
