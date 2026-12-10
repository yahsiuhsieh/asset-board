"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import {
  ChartNoAxesCombined,
  LayoutDashboard,
  ListChecks,
  List,
  ChevronRight,
  Building2,
  CheckCircle2,
  Printer,
  ShieldAlert,
} from "lucide-react";

import { ReportIssueCounts, ReportIssueNumber } from "./ReportIssueCounts";
import { AnnualTransactionAppendix } from "./AnnualTransactionAppendix";
import { AnnualPortfolioPerformance } from "./AnnualPortfolioPerformance";
import { AnnualPropertyScorecard } from "./AnnualPropertyScorecard";
import { AnnualReportOverview, getReportReviewMonths, signedMoney, formatMoney as formatCurrency, type ReportPropertyDetails } from "./AnnualReportOverview";
import { PortfolioYearSelect } from "./PortfolioYearSelect";
import { PageHeader } from "@/components/layout/PageHeader";
import pageStyles from "@/components/layout/page-header.module.css";
import s from "./annual-report.module.css";
import { getAnnualQualityIssueDisplay } from "@/lib/real-estate-annual-quality-display";
import {
  getPortfolioAnnualReportFilename,
  serializePortfolioAnnualReportCsv
} from "@/lib/real-estate-annual-statement";
import type {
  PortfolioAnnualReportModel
} from "@/lib/real-estate-annual-report";
import { cn } from "@/lib/utils";
import { PortfolioAnnualExportGate } from "./PortfolioAnnualExportGate";


interface AnnualReportPreviewPageProps {
  annualReportYears: string[];
  report: PortfolioAnnualReportModel;
  propertyDetails: ReportPropertyDetails;
  currentMonth: string;
}

const chapterIcons = {
  "Executive Summary": LayoutDashboard,
  "Portfolio Performance": ChartNoAxesCombined,
  "Property Scorecards": Building2,
  "Data Readiness": ListChecks,
  "Transaction Appendix": List
};
type Chapter = keyof typeof chapterIcons;

const percentFormatter = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 1
});

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium"
});

function formatPercent(value: number | null): string {
  if (value == null || !Number.isFinite(value)) {
    return "N/A";
  }

  return percentFormatter.format(value);
}

function formatGeneratedDate(value: string): string {
  return dateFormatter.format(new Date(value));
}

function ReportSection({ children, title, selected, period }: {
  children: ReactNode; title: Chapter; selected: Chapter; period?: string;
}) {
  const Icon = chapterIcons[title];
  return <section className={s.chapter} hidden={selected !== title} aria-label={title}>
    <h2><Icon size={21}/>{title}{period && <small className={s.chapterPeriod}>{period}</small>}</h2>{children}
  </section>;
}

function EmptyPanel({ message }: { message: string }) {
  return (
    <div className="flex h-full min-h-48 items-center justify-center rounded-md border border-dashed border-border bg-secondary/60 px-4 text-center text-sm font-semibold text-muted-foreground">
      {message}
    </div>
  );
}

function IssueSummary({ report }: { report: PortfolioAnnualReportModel }) {
  const issueResults = report.annualQualityResults.filter(
    (result) => result.issues.length > 0
  );

  if (issueResults.length === 0) {
    return null;
  }

  return (
    <div className="grid gap-3">
      {issueResults.map((result) => (
        <div className="rounded-md border border-border bg-card p-4 print:bg-white" key={result.propertyId}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3 className="font-semibold text-foreground">{result.propertyName}</h3>
              <p className="mt-1 text-xs font-semibold text-muted-foreground">
                <ReportIssueCounts exceptions={result.blockingIssues.length} warnings={result.warningIssues.length}/>
              </p>
            </div>
            <Link
              className="inline-flex h-8 w-fit items-center justify-center rounded-md border border-border bg-card px-3 text-sm font-semibold text-foreground hover:bg-secondary print:hidden"
              href={`/real-estate/${result.propertyId}?annualReportYear=${report.year}`}
            >
              View Property
            </Link>
          </div>
          <div className="mt-3 grid gap-2">
            {result.issues.map((issue) => {
              const display = getAnnualQualityIssueDisplay(issue);
              const isBlocking = issue.severity === "blocking";

              return (
                <div
                  className={cn(
                    "grid gap-2 rounded-md border px-3 py-2 sm:grid-cols-[minmax(0,1fr)_auto]",
                    isBlocking
                      ? "border-red-100 bg-red-50/70 dark:border-red-900/60 dark:bg-red-950/35"
                      : "border-amber-100 bg-amber-50/80 dark:border-amber-900/60 dark:bg-amber-950/35"
                  )}
                  key={issue.id}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {display.title}
                    </p>
                    <p className="mt-0.5 text-xs font-medium leading-5 text-muted-foreground">
                      {display.detail}
                    </p>
                  </div>
                  {display.meta ? (
                    <span className="h-fit w-fit rounded-md border border-border bg-card px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                      {display.meta}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function AnnualReportPreviewPage({
  annualReportYears, propertyDetails, currentMonth, report
}: AnnualReportPreviewPageProps) {
  const [chapter, setChapter] = useState<Chapter>("Property Scorecards");
  const [openProperty, setOpenProperty] = useState<string | null>(report.propertyScorecards[0]?.propertyId ?? null);
  const reviewMonths = getReportReviewMonths({ report, propertyDetails, currentMonth });
  const total = report.statement.totalRow;
  const chapters = useRef<HTMLDivElement>(null);
  const chapterDestination = useRef<HTMLDivElement>(null);
  function showChapter(next: Chapter) {
    // Scroll against the new chapter's layout.
    flushSync(() => setChapter(next));
    const mobile = window.matchMedia("(max-width: 760px)").matches;
    if (mobile || (chapterDestination.current && chapterDestination.current.getBoundingClientRect().top < 0)) {
      const target = mobile ? chapterDestination.current : chapters.current;
      target?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
  }
  const hasReportData =
    report.statement.propertyRows.length > 0 || report.transactionRows.length > 0;
  const hasHardBlockingIssues = report.status.hardBlockingIssueCount > 0;
  function downloadAnnualReportCsv() {
    const csv = serializePortfolioAnnualReportCsv(
      report.statement,
      report.transactionRows
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = getPortfolioAnnualReportFilename(report.year);
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function printReport() {
    window.print();
  }

  return (
    <article className={`${pageStyles.frame} ${s.page} annual-report-document`} data-testid="annual-report-document">
      <PageHeader
        className={s.mast}
        title="Annual report"
        description={<p><span>{report.periodLabel} reporting period · As of {formatGeneratedDate(report.generatedAt)}</span>
          <a className={s.chapterLink} href="#report-chapters">Report chapters ↓</a></p>}
        actions={<>
          <PortfolioYearSelect parameter="year" year={report.year} years={annualReportYears}/>
          <PortfolioAnnualExportGate results={report.annualQualityResults} year={report.year} canExport={hasReportData} onExport={downloadAnnualReportCsv}/>
          <button className={s.button} onClick={printReport} disabled={hasHardBlockingIssues} aria-label="Print / Save PDF"
            title={hasHardBlockingIssues ? "Resolve the required exceptions before printing" : "Print / Save PDF"}><Printer size={17}/></button>
        </>}
      />
      <AnnualReportOverview report={report} months={reviewMonths} propertyDetails={propertyDetails}/>
      <div className={s.chapters} id="report-chapters" ref={chapters}>
        <nav className={s.chapterNav} aria-label="Report chapters"><h2>Report chapters</h2>
          <div>{(Object.keys(chapterIcons) as Chapter[]).map(name => {
            const Icon = chapterIcons[name];
            return <button key={name} type="button" aria-current={chapter === name ? "page" : undefined}
              onClick={() => showChapter(name)}><Icon size={17}/>{name}</button>;
          })}</div>
        </nav>
        <div className={s.chapterDestination} ref={chapterDestination}>
        <div className={s.chapterPanel}>
        <ReportSection selected={chapter} title="Executive Summary">
          <section className={s.summaryGroup}>
            <h3>Portfolio position</h3>
            <dl>
              <div><dt>Portfolio value</dt><dd>{formatCurrency(report.portfolio.currentValue)}</dd></div>
              <div><dt>Equity</dt><dd>{formatCurrency(report.portfolio.equity)}</dd></div>
              <div><dt>Properties</dt><dd>{report.portfolio.propertyCount}</dd></div>
            </dl>
          </section>
          <section className={s.summaryGroup}>
            <h3>Annual operating results</h3>
            <dl>
              {[
                { label: "Rent collected", value: total.rentCollected },
                { label: "Operating expenses", value: -total.totalOperatingExpenses },
                { label: "Net operating income (NOI)", value: total.noi, className: s.summarySubtotal },
                { label: "Scheduled debt service", value: -total.scheduledDebtService },
                { label: "Cash flow after debt service", value: total.cashFlowAfterDebtService, className: s.summaryTotal }
              ].map(row => <div key={row.label} className={row.className}>
                <dt>{row.label}</dt><dd data-tone={Math.sign(row.value)}>{signedMoney(row.value)}</dd>
              </div>)}
            </dl>
          </section>
          <section className={s.summaryGroup}>
            <h3>Returns &amp; ratios</h3>
            <dl>
              <div><dt>Cash-on-cash return</dt><dd>{formatPercent(total.cashOnCashReturn)}</dd></div>
              <div><dt>Expense ratio</dt><dd>{formatPercent(total.expenseRatio)}</dd></div>
            </dl>
          </section>
          <button type="button" className={s.summaryReview} onClick={() => showChapter("Data Readiness")}>
            Review issues <span>{report.status.warningIssueCount + report.status.blockingIssueCount}</span>
            <span className={s.readinessLink}>Data Readiness <ChevronRight size={15} aria-hidden="true"/></span>
          </button>
        </ReportSection>

        <ReportSection selected={chapter} title="Portfolio Performance" period={report.periodLabel}>
          <AnnualPortfolioPerformance report={report}/>
        </ReportSection>

        <ReportSection selected={chapter} title="Property Scorecards">
          <div className={cn("grid gap-4", s.scoreList)}>
            {report.propertyScorecards.length > 0 ? (
              report.propertyScorecards.map(scorecard => (
                <AnnualPropertyScorecard key={scorecard.propertyId} property={scorecard} period={report.periodLabel} image={propertyDetails[scorecard.propertyId]?.image}
                  open={openProperty === scorecard.propertyId}
                  onToggle={() => setOpenProperty(previous => previous === scorecard.propertyId ? null : scorecard.propertyId)}/>
              ))
            ) : (
              <EmptyPanel message="No properties are available in this report year." />
            )}
          </div>
        </ReportSection>

        <ReportSection selected={chapter} title="Data Readiness">
          <div className={s.readinessHead}>
            <span className={s.status} data-ready={report.status.label === "Ready"}>
              {report.status.label === "Ready" ? <CheckCircle2 size={17}/> : <ShieldAlert size={17}/>}
              {report.status.label === "Ready" ? "Ready to export" : report.status.label}
            </span>
            <ReportIssueCounts exceptions={report.status.blockingIssueCount} warnings={report.status.warningIssueCount}/>
          </div>
          <IssueSummary report={report}/>
          <h3 className="mb-2 mt-4 font-semibold">Property reviews</h3>
          <table className={s.reviewTable}>
            <thead><tr>{["Property", "Open months", "Exceptions", "Warnings"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{report.propertyScorecards.map(p => {
              const inPeriod = reviewMonths.filter(month => month.status !== "Outside period" &&
                month.eligible.some(property => property.propertyId === p.propertyId));
              const openMonths = inPeriod.filter(month => month.open.some(property => property.propertyId === p.propertyId));
              return <tr key={p.propertyId}>
                <th scope="row">{p.propertyName}</th>
                <td>
                  {openMonths.length ? <ul className={s.reviewLinks}>{openMonths.map(month => <li key={month.key}>
                    <Link href={{ pathname: `/real-estate/${p.propertyId}/monthly-review`,
                      query: { reviewMonth: month.key, annualReportYear: report.year } }}>
                      {month.name.slice(0, 3)} · {month.status}
                    </Link>
                  </li>)}</ul> : inPeriod.length ? "All closed" : "Outside period"}
                </td>
                <td><small>Exceptions </small><ReportIssueNumber kind="exception" count={p.blockingIssues.length}/></td>
                <td><small>Warnings </small><ReportIssueNumber kind="warning" count={p.warningIssues.length}/></td>
              </tr>;
            })}</tbody>
          </table>
        </ReportSection>

        <ReportSection selected={chapter} title="Transaction Appendix">
          <AnnualTransactionAppendix key={report.year} summary={report.transactionSummary}/>
        </ReportSection>
        </div>
        </div>
      </div>
    </article>
  );
}
