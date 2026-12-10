import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AnnualReportTransactionSummary } from "@/lib/real-estate-annual-report";
import { signedMoney } from "./AnnualReportOverview";
import s from "./annual-report.module.css";

const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const pageSize = 5;

export function AnnualTransactionAppendix({ summary }: { summary: AnnualReportTransactionSummary }) {
  const [page, setPage] = useState(0);
  const rows = summary.previewRows;
  const start = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1)) * pageSize;
  const end = Math.min(rows.length, start + pageSize);
  return <>
    <div className={s.ledgerStats}><strong>{summary.totalCount} transactions</strong>
      <span>Rental income {summary.rentalIncomeCount}</span><span>Expenses {summary.expenseCount}</span></div>
    {rows.length ? <>
      <p className={s.printCaption}>{rows.length < summary.totalCount
        ? `Showing ${rows.length} of ${summary.totalCount} transactions. The CSV includes all ${summary.totalCount}.`
        : `All ${summary.totalCount} transactions are included below.`}</p>
      <table className={s.ledger}><thead><tr>{["Date", "Category / description", "Type", "Property", "Amount"].map(label =>
        <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => {
          const income = row.type === "rental_income";
          const amount = income ? row.amount : -row.amount;
          const category = row.category === "hoa" ? "HOA" : row.category || "Uncategorized";
          return <tr key={index} className={index < start || index >= end ? s.offPage : undefined}>
            <td>{date.format(new Date(row.date))}</td>
            <td><span>{income ? "Rental income" : category}</span><small>{row.description}</small></td>
            <td>{income ? "Income" : "Expense"}</td><td>{row.propertyName}</td>
            <td data-tone={Math.sign(amount)}>{signedMoney(amount)}</td>
          </tr>;
        })}</tbody>
      </table>
      <div className={s.ledgerControls}><span aria-live="polite">{start + 1}–{end} of {rows.length} preview rows</span>
        <button type="button" aria-label="Previous transactions" disabled={!start} onClick={() => setPage(start / pageSize - 1)}><ChevronLeft size={16}/></button>
        <button type="button" aria-label="Next transactions" disabled={end === rows.length} onClick={() => setPage(start / pageSize + 1)}><ChevronRight size={16}/></button>
      </div><p className={s.csvHint}>The full CSV includes all {summary.totalCount} transactions.</p>
    </> : <p>No exportable rent or expense transactions for this report year.</p>}
  </>;
}
