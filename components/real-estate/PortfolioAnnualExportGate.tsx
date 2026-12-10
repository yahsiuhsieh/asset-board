"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, Download, LockKeyhole, X } from "lucide-react";
import { hasBlockingAnnualQualityIssues, hasHardBlockingAnnualQualityIssues, type PropertyAnnualQualityResult } from "@/lib/real-estate-annual-quality";
import { getAnnualQualityIssueDisplay } from "@/lib/real-estate-annual-quality-display";
import s from "./annual-report.module.css";

export function PortfolioAnnualExportGate({ results, year, canExport, onExport }: {
  results: PropertyAnnualQualityResult[];
  year: string;
  canExport: boolean;
  onExport: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reviewed, setReviewed] = useState(false);
  const hardBlock = hasHardBlockingAnnualQualityIssues(results);
  const blocked = hasBlockingAnnualQualityIssues(results);

  function requestExport() {
    if (blocked) {
      setReviewed(false);
      dialog.current?.showModal();
    } else if (canExport) onExport();
  }

  return <>
    <button className={s.primary} type="button" onClick={requestExport} disabled={!canExport && !blocked}
      data-testid="annual-report-preview-csv-button" aria-haspopup={blocked ? "dialog" : undefined}><Download size={17}/> Export CSV</button>
    <dialog ref={dialog} className={s.dialog} aria-labelledby="export-heading">
      <div className={s.dialogHead}><small>{year} annual report</small>
        <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}><X size={19}/></button></div>
      <h2 id="export-heading">{hardBlock ? "CSV export blocked" : "Review before export"}</h2>
      <p>{hardBlock ? "Resolve the required exceptions before exporting." : "Review the outstanding items below before exporting this report."}</p>
      {results.filter(p => p.issues.length).map(p =>
        <section className={s.issue} key={p.propertyId}><h3>{p.propertyName}</h3>
          {p.issues.map(issue => {
            const display = getAnnualQualityIssueDisplay(issue);
            return <div key={issue.id}><strong>{display.title}</strong> <small>{issue.severity === "warning" ? "Warning" : "Exception"}</small>
              <p>{display.detail}{display.meta && " · " + display.meta}</p>
              {issue.months?.length ? issue.months.map(month =>
                <Link key={month} href={{ pathname: `/real-estate/${p.propertyId}/monthly-review`, query: { reviewMonth: month, annualReportYear: year } }}>
                  Review {month}<ChevronRight size={14}/></Link>) :
                <Link href={{ pathname: `/real-estate/${p.propertyId}`, query: { annualReportYear: year } }}>View property<ChevronRight size={14}/></Link>}
            </div>;
          })}
        </section>)}
      {!canExport && <p>This report has no properties or transactions to export.</p>}
      {!hardBlock && canExport && <label><input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)}/> I reviewed these issues and want to export anyway.</label>}
      <footer><button className={s.button} onClick={() => dialog.current?.close()}>Cancel</button>
        <button className={s.primary} disabled={hardBlock || !canExport || !reviewed} onClick={() => {
          if (hardBlock || !canExport || !reviewed) return;
          onExport();
          dialog.current?.close();
        }}>{hardBlock ? <LockKeyhole size={16}/> : <Download size={16}/>} {hardBlock ? "Export blocked" : "Export anyway"}</button>
      </footer>
    </dialog>
  </>;
}
