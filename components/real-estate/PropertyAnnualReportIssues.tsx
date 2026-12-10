"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ChevronDown } from "lucide-react";

import { ReportIssueCounts, ReportIssueNumber } from "./ReportIssueCounts";
import s from "./detail.module.css";
import { getAnnualQualityIssueDisplay } from "@/lib/real-estate-annual-quality-display";
import type {
  AnnualQualityIssue,
  PropertyAnnualQualityResult
} from "@/lib/real-estate-annual-quality";

interface PropertyAnnualReportIssuesProps {
  performanceYear: string;
  annualReportYear: string;
  annualReportYears: string[];
  qualityResult: PropertyAnnualQualityResult;
}

function IssueRow({ issue }: { issue: AnnualQualityIssue }) {
  const display = getAnnualQualityIssueDisplay(issue);

  return (
    <div className="grid gap-1 border-b border-border/70 px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">{display.title}</p>
        <p className="mt-1 text-xs font-medium leading-relaxed text-muted-foreground">
          {display.detail}
        </p>
      </div>
      <div className="sm:justify-self-end">
        {display.meta ? (
          <span className="inline-flex rounded-md bg-secondary px-2 py-1 text-xs font-semibold text-muted-foreground">
            {display.meta}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function IssueGroup({
  issues,
  title,
  tone
}: {
  issues: AnnualQualityIssue[];
  title: string;
  tone: "blocking" | "warning";
}) {
  if (issues.length === 0) {
    return null;
  }

  const headingClassName =
    tone === "blocking"
      ? "bg-red-50/80 text-red-700 dark:bg-red-950/35 dark:text-red-300"
      : "bg-amber-50/80 text-amber-700 dark:bg-amber-950/35 dark:text-amber-300";

  return (
    <div>
      <div
        className={`flex items-center justify-between gap-3 border-b border-border/70 px-4 py-2 ${headingClassName}`}
      >
        <span className="text-xs font-semibold uppercase tracking-[0.14em]">
          {title}
        </span>
        <span className="text-xs font-semibold">
          <ReportIssueNumber kind={tone === "blocking" ? "exception" : "warning"} count={issues.length}/> {issues.length === 1 ? "issue" : "issues"}
        </span>
      </div>
      {issues.map((issue) => (
        <IssueRow issue={issue} key={issue.id} />
      ))}
    </div>
  );
}

export function PropertyAnnualReportIssues({
  performanceYear,
  annualReportYear,
  annualReportYears,
  qualityResult
}: PropertyAnnualReportIssuesProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isExpanded, setIsExpanded] = useState(false);
  const hasIssues = qualityResult.issues.length > 0;
  const blockingIssueCount = qualityResult.blockingIssues.length;
  const warningIssueCount = qualityResult.warningIssues.length;

  if (!hasIssues) {
    return null;
  }

  function handleYearChange(year: string) {
    const params = new URLSearchParams(searchParams.toString());

    params.set("annualReportYear", year);
    params.set("performanceYear", performanceYear);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <div className={s.report}>
      <button type="button" aria-expanded={isExpanded} aria-controls="property-annual-report-issues" onClick={() => setIsExpanded(!isExpanded)}>
        <AlertTriangle size={17}/>
        <span><strong>{annualReportYear} Annual Report</strong><small><ReportIssueCounts exceptions={blockingIssueCount} warnings={warningIssueCount}/></small></span>
        <ChevronDown size={15}/>
      </button>
      {isExpanded && <div id="property-annual-report-issues" className="grid gap-2">
          <label className="sr-only" htmlFor="property-annual-report-year">
            Report year
          </label>
          <select
            aria-label="Report year"
            className="h-10 rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring"
            id="property-annual-report-year"
            onChange={(event) => handleYearChange(event.target.value)}
            value={annualReportYear}
          >
            {annualReportYears.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>

          <div className="overflow-hidden rounded-md border border-border">
            <IssueGroup
              issues={qualityResult.blockingIssues}
              title="Exceptions"
              tone="blocking"
            />
            <IssueGroup
              issues={qualityResult.warningIssues}
              title="Warnings"
              tone="warning"
            />
          </div>
      </div>}
    </div>
  );
}
