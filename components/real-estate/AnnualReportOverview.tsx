"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Building2, CalendarCheck2, Check, ChevronRight, CircleAlert, CircleCheck, Clock3, Landmark, Minus } from "lucide-react";
import type { PortfolioAnnualReportModel } from "@/lib/real-estate-annual-report";
import s from "./annual-report.module.css";

export type ReportPropertyDetails = Record<string, { image: string | null; closedMonths: string[] }>;

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const formatMoney = (value: number) => money.format(value);
export const signedMoney = (value: number) => (value > 0 ? "+" : value < 0 ? "−" : "") + money.format(Math.abs(value));
const monthNames = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2000, i, 1))
  .toLocaleString("en-US", { month: "long", timeZone: "UTC" }));

export function ReportThumbnail({ src }: { src?: string | null }) {
  return <span className={s.thumbnail}>{src
    ? <Image src={src} alt="" width={60} height={44} loading="eager" unoptimized/>
    : <Building2 aria-hidden="true" size={18}/>}</span>;
}

interface OverviewProps {
  report: PortfolioAnnualReportModel;
  propertyDetails: ReportPropertyDetails;
  currentMonth: string;
}

export function getReportReviewMonths({ report, propertyDetails, currentMonth }: OverviewProps) {
  return monthNames.map((name, i) => {
    const key = report.year + "-" + String(i + 1).padStart(2, "0");
    const eligible = report.propertyScorecards.filter(p => !p.purchasedAt || p.purchasedAt.slice(0, 7) <= key);
    const open = eligible.filter(p => !propertyDetails[p.propertyId]?.closedMonths.includes(key));
    const outside = key > currentMonth || (report.throughMonth && key > report.throughMonth) || !eligible.length;
    const status = outside ? "Outside period" : !open.length ? "Closed" : key === currentMonth ? "In progress" : "Needs review";
    return { key, name, eligible, open, status };
  });
}

type ReviewMonths = ReturnType<typeof getReportReviewMonths>;

function ReviewCalendar({ year, months }: { year: string; months: ReviewMonths }) {
  const due = months.filter(m => m.status === "Needs review");
  const [selected, setSelected] = useState(() => (due[0] ?? months.filter(m => m.status !== "Outside period").at(-1))?.key);
  const month = months.find(m => m.key === selected);
  return <section className={s.card}>
    <h2><CalendarCheck2/> Monthly review</h2>
    <p className={s.hint}>{!month ? "No months to review in this period." : due.length
      ? `${due.length} ${due.length === 1 ? "month needs" : "months need"} review.`
      : "No overdue monthly reviews."}</p>
    <div className={s.calendar}>{months.map(m => {
      const Icon = m.status === "Closed" ? Check : m.status === "In progress" ? Clock3 : m.status === "Needs review" ? CircleAlert : Minus;
      return <button key={m.key} type="button" disabled={m.status === "Outside period"} data-status={m.status}
        aria-label={m.name + " · " + m.status} aria-pressed={m.key === selected} onClick={() => setSelected(m.key)}>
        <Icon size={13}/>{m.name.slice(0, 3)}
      </button>;
    })}</div>
    {month && <div className={s.monthDetail} aria-live="polite">
      <strong>{month.name}</strong> <small>{month.status}</small>
      <div>{(month.open.length ? month.open : month.eligible).map(p =>
        <Link key={p.propertyId} href={{ pathname: `/real-estate/${p.propertyId}/monthly-review`, query: { reviewMonth: month.key, annualReportYear: year } }}>
          {p.propertyName}<ChevronRight size={14}/>
        </Link>)}</div>
    </div>}
  </section>;
}

export function AnnualReportOverview({ report, propertyDetails, months }: Omit<OverviewProps, "currentMonth"> & {
  months: ReviewMonths;
}) {
  const total = report.statement.totalRow;
  const ready = report.status.label === "Ready";
  const StatusIcon = ready ? CircleCheck : CircleAlert;
  return <>
    <section className={s.hero} aria-label="Annual cash flow">
      <div><strong>Cash flow after debt service</strong>
        <div className={s.big} data-tone={Math.sign(total.cashFlowAfterDebtService)}>{signedMoney(total.cashFlowAfterDebtService)}</div>
        <span className={s.status} data-ready={ready}><StatusIcon size={15}/>{ready ? "Ready to export" : report.status.label}</span>
      </div>
      <dl className={s.sum}>
        <div><dt><ArrowDownLeft/>Rent collected</dt><dd data-tone={Math.sign(total.rentCollected)}>{signedMoney(total.rentCollected)}</dd></div>
        <div><dt><ArrowUpRight/>Operating expenses</dt><dd data-tone={Math.sign(-total.totalOperatingExpenses)}>{signedMoney(-total.totalOperatingExpenses)}</dd></div>
        <div><dt><Landmark/>Scheduled debt service</dt><dd>{formatMoney(total.scheduledDebtService)}</dd></div>
      </dl>
    </section>
    <div className={s.overviewGrid}>
      <section className={s.card}><h2><Building2/> Property breakdown <small>{report.portfolio.propertyCount} properties</small></h2>
        <p className={s.hint}>Recorded income and expenses by property.</p>
        <table className={s.propertyTable}><thead><tr><th>Property</th><th>Rent collected</th><th>Operating expenses</th><th>Net cash flow</th></tr></thead>
          <tbody>{report.propertyScorecards.map(p => <tr key={p.propertyId}><th scope="row"><div className={s.house}>
            <ReportThumbnail src={propertyDetails[p.propertyId]?.image}/><span>{p.propertyName}<small>{p.propertyAddress}</small></span>
          </div></th><td data-label="Rent collected">{formatMoney(p.rentCollected)}</td>
          <td data-label="Operating expenses">{signedMoney(-p.totalOperatingExpenses)}</td>
          <td data-label="Net cash flow" data-tone={Math.sign(p.cashFlowAfterDebtService)}>{signedMoney(p.cashFlowAfterDebtService)}</td></tr>)}</tbody>
        </table>
        {!report.propertyScorecards.length && <p className={s.hint}>No properties in this report.</p>}
      </section>
      <ReviewCalendar year={report.year} months={months}/>
    </div>
  </>;
}
