"use client";

import { useState } from "react";
import { axisMoney, axisMonth, PerformanceTooltip } from "./PerformanceTooltip";
import s from "./detail.module.css";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { PropertyValueEquityPoint } from "@/lib/real-estate-history";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0
});
const chartColors = {
  value: "hsl(var(--chart-value))",
  mortgage: "hsl(var(--chart-mortgage))",
  equity: "hsl(var(--chart-equity))",
} as const;

const propertyValueLineConfigs = [
  {
    dataKey: "currentMarketValue",
    label: "Current Value",
    stroke: chartColors.value
  },
  {
    dataKey: "remainingMortgageBalance",
    label: "Mortgage Balance",
    stroke: chartColors.mortgage
  },
  {
    dataKey: "equity",
    label: "Equity",
    stroke: chartColors.equity
  }
] as const;

const chartMargin = { bottom: 0, left: 0, right: 12, top: 18 };
const chartAxisColor = "hsl(var(--muted-foreground))";
const chartGridColor = "hsl(var(--border))";
const chartDotFill = "hsl(var(--card))";
function getPropertyValueGradientId(dataKey: string) {
  return `property-value-${dataKey}-area`;
}

function ChartLegend({
  items
}: {
  items: Array<{
    color: string;
    label: string;
  }>;
}) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-muted-foreground">
      {items.map((item) => (
        <span className="inline-flex items-center gap-2" key={item.label}>
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: item.color }}
          />
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function PropertyValueEquityChart({
  points, year
}: {
  points: PropertyValueEquityPoint[];
  year: string;
}) {
  const [width, setWidth] = useState(0);
  const monthTicks = points.filter((p,i) => i === 0 || points[i-1].date.slice(0,7) !== p.date.slice(0,7)).map(p => p.date);
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-7">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h3 className="text-xl font-semibold tracking-tight">Value, Mortgage & Equity</h3>
        <span className="text-sm font-medium text-muted-foreground">
          {points.length} point{points.length === 1 ? "" : "s"}
        </span>
      </div>
      {points.length > 0 ? (
        <div className="min-w-0">
          <div className={s.chartDock}><div className="relative h-64 min-w-0">
            <ResponsiveContainer onResize={setWidth} height="100%" minWidth={0} width="100%">
              <AreaChart data={points} margin={chartMargin}>
                <defs>
                  {propertyValueLineConfigs.map((config) => (
                    <linearGradient
                      id={getPropertyValueGradientId(config.dataKey)}
                      key={config.dataKey}
                      x1="0"
                      x2="0"
                      y1="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor={config.stroke} stopOpacity={0.26} />
                      <stop offset="95%" stopColor={config.stroke} stopOpacity={0.03} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid
                  stroke={chartGridColor}
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  axisLine={false}
                  dataKey="date"
                  ticks={monthTicks}
                  tickFormatter={axisMonth}
                  fontSize={12}
                  tick={{ fill: chartAxisColor }}
                  tickLine={false}
                  tickMargin={8}
                />
                <YAxis
                  axisLine={false}
                  fontSize={12}
                  tick={{ fill: chartAxisColor }}
                  tickFormatter={value => axisMoney.format(Number(value))}
                  tickLine={false}
                  width={58}
                />
                <Tooltip
                  isAnimationActive={false}
                  wrapperStyle={{ position: "absolute", inset: 0, transform: "none", pointerEvents: "none" }}
                  content={({ active, label, coordinate, payload }) => {
                    const point: PropertyValueEquityPoint | undefined = payload?.[0]?.payload;
                    if (!active || !coordinate || !point || !width) return null;
                    return <PerformanceTooltip title={String(label)} width={width} height={256}
                      x={coordinate.x} y={coordinate.y ?? 100} clearance={6}
                      rows={[
                        { label: "Current Value", value: currencyFormatter.format(point.currentMarketValue), color: chartColors.value },
                        { label: "Equity", value: currencyFormatter.format(point.equity), color: chartColors.equity },
                        { label: "Mortgage Balance", value: currencyFormatter.format(point.remainingMortgageBalance), color: chartColors.mortgage }
                      ]}/>;
                  }}
                />
                {propertyValueLineConfigs.map((config) => (
                  <Area
                    activeDot={{ fill: config.stroke, r: 5 }}
                    dataKey={config.dataKey}
                    dot={{
                      fill: chartDotFill,
                      r: 3,
                      stroke: config.stroke,
                      strokeWidth: 2
                    }}
                    fill={`url(#${getPropertyValueGradientId(config.dataKey)})`}
                    key={config.dataKey}
                    stroke={config.stroke}
                    strokeWidth={2.5}
                    type="monotone"
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer></div>
          </div>
          <ChartLegend
            items={propertyValueLineConfigs.map((config) => ({
              color: config.stroke,
              label: config.label
            }))}
          />
        </div>
      ) : (
        <div className="flex h-64 items-center justify-center rounded-md bg-secondary text-sm font-semibold text-muted-foreground">
          No value history for {year}.
        </div>
      )}
    </div>
  );
}
