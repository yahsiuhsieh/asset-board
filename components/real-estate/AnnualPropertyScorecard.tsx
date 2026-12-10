"use client";

import { useState } from "react";
import { ChevronDown, FileText } from "lucide-react";
import type { AnnualReportPropertyScorecard } from "@/lib/real-estate-annual-report";
import { formatMoney, ReportThumbnail, signedMoney } from "./AnnualReportOverview";
import { ReportIssueCounts } from "./ReportIssueCounts";
import s from "./annual-report.module.css";

const wholeDollars = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 0
});
function assetValue(value: number) {
  return Number.isInteger(value) ? wholeDollars.format(value) : formatMoney(value);
}

function Fields({ title, rows }: { title: string; rows: [string, string][] }) {
  return <section><h4>{title}</h4><dl>{rows.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>;
}

export function AnnualPropertyScorecard({ property: p, period, image, open, onToggle }: {
  property: AnnualReportPropertyScorecard; period: string; image?: string | null; open: boolean; onToggle: () => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const panelId = "report-score-" + p.propertyId;
  const detailsId = panelId + "-details";
  const operatingRows = [
    { label: "Rent collected", amount: p.rentCollected },
    { label: "Operating expenses", amount: -p.totalOperatingExpenses },
    { label: "Net operating income (NOI)", amount: p.noi, style: s.scoreSubtotal },
    { label: "Debt service", amount: -p.scheduledDebtService },
    { label: "Cash flow after debt", amount: p.cashFlowAfterDebtService, style: s.scoreTotal }
  ];

  return <article className={s.score}>
    <h3><button type="button" className={s.scoreToggle} aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
      <ReportThumbnail src={image}/>
      <span className={s.identity}>
        <span className={s.scoreName}>{p.propertyName} <span className={s.rentalStatus}>{p.rentalStatus === "vacant" ? "Vacant" : "Rented"}</span></span>
        <small>{p.propertyAddress}</small>
        <ReportIssueCounts exceptions={p.blockingIssues.length} warnings={p.warningIssues.length} hideZero/>
      </span>
      <span className={s.headline}><small>Cash flow after debt</small><strong data-tone={Math.sign(p.cashFlowAfterDebtService)}>{signedMoney(p.cashFlowAfterDebtService)}</strong></span>
      <ChevronDown size={17} aria-hidden="true"/>
    </button></h3>
    <div className={s.scoreReveal} data-open={open} id={panelId}>
      <div className={s.scoreClip}><div className={s.scoreBody}>
        <div className={s.scoreColumns}>
          <section><h4>{period} operating results</h4>
            <dl>{operatingRows.map(row =>
              <div key={row.label} className={row.style}><dt>{row.label}</dt><dd data-tone={Math.sign(row.amount)}>{signedMoney(row.amount)}</dd></div>)}</dl>
            <dl className={s.scoreReturn}><div><dt>Cash-on-cash return</dt>
              <dd>{p.cashOnCashReturn == null ? "N/A" : p.cashOnCashReturn.toLocaleString("en-US", { style: "percent", maximumFractionDigits: 1 })}</dd>
            </div></dl>
          </section>
          <Fields title="Property value & equity" rows={[
            ["Current value", assetValue(p.currentValue)], ["Equity", assetValue(p.equity)], ["Mortgage balance", assetValue(p.mortgageBalance)]
          ]}/>
        </div>
        <button type="button" className={s.detailsToggle} aria-expanded={detailsOpen} aria-controls={detailsId} onClick={() => setDetailsOpen(!detailsOpen)}>
          <FileText size={16} aria-hidden="true"/>Property details<ChevronDown size={16} aria-hidden="true"/>
        </button>
        <div className={s.scoreDetails} id={detailsId} hidden={!detailsOpen}>
          <Fields title="Property & ownership" rows={[
            ["County", p.county ?? "N/A"], ["Parcel", p.parcelNumber ?? "N/A"],
            ["Purchase date", p.purchasedAt ? new Date(p.purchasedAt).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" }) : "N/A"],
            ["Purchase price", assetValue(p.purchasePrice)], ["Cash invested", assetValue(p.cashInvested)]
          ]}/>
          <Fields title="Financing & rent" rows={[
            ["Monthly mortgage", formatMoney(p.monthlyMortgage)], ["Monthly rent", formatMoney(p.monthlyRent)], ["Expected rent", formatMoney(p.expectedRent)]
          ]}/>
        </div>
      </div></div>
    </div>
  </article>;
}
