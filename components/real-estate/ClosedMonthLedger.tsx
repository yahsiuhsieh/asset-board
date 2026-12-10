import { DollarSign, ReceiptText } from "lucide-react";
import { expenseCategoryLabels, getExpenseTransactionsForMonth } from "@/lib/real-estate-expenses";
import { getRentalIncomeTransactionsForReviewMonth, getTransactionReviewMonth, type MonthlyReviewAssessment } from "@/lib/real-estate-monthly-review";
import type { RealEstatePropertyTransaction } from "@/types/wealth";
import s from "./detail.module.css";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function normalizeText(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function LedgerRow({ transaction }: { transaction: RealEstatePropertyTransaction }) {
  const t = transaction;
  const credit = t.direction === "credit";
  const ignored = t.classification === "ignored";
  const label = ignored ? t.description : credit ? "Rent deposit" : t.category ? expenseCategoryLabels[t.category] : "Uncategorized";
  const seen = new Set([normalizeText(label)]);
  const details = [
    ["Description", t.description], ["Account", t.accountName], ["Posted", t.postedAt],
    ["Memo", t.memo], ["Note", t.note]
  ].filter(([, value]) => {
    if (!value) return false;
    const key = normalizeText(value);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return <details className={s.ledgerRow} name={`monthly-ledger-${t.assetId}`}>
    <summary><time dateTime={t.postedAt}>{shortDate.format(new Date(t.postedAt.slice(0,10) + "T12:00:00Z"))}</time>
      <span>{label}</span><b className={ignored || !t.amount ? undefined : credit ? s.gain : s.loss}>
        {ignored || !t.amount ? "" : credit ? "+" : "−"}{money.format(Math.abs(t.amount))}</b></summary>
    <dl className={s.ledgerDetails}>{details.map(([field, value]) =>
      <div key={field}><dt>{field}</dt><dd>{value}</dd></div>
    )}</dl>
  </details>;
}

export function ClosedMonthLedger({ assessment, transactions, kind }: {
  assessment: MonthlyReviewAssessment; transactions: RealEstatePropertyTransaction[]; kind: "rent" | "expenses";
}) {
  const rent = kind === "rent";
  const month = assessment.reviewMonth;
  const rows = rent ? getRentalIncomeTransactionsForReviewMonth(transactions, month) : getExpenseTransactionsForMonth(transactions, month);
  const ignored = transactions.filter(t => t.classification === "ignored" && t.direction === (rent ? "credit" : "debit") && getTransactionReviewMonth(t) === month);
  const total = rent ? assessment.rentCollected : assessment.recordedExpenses;
  const Icon = rent ? DollarSign : ReceiptText;
  return <section className={s.ledgerPanel}>
    <div className={s.ledgerHeading}><Icon size={18}/><h3>{rent ? "Rent collection" : "Expense transactions"}</h3>
      <small>{rows.length} {rows.length === 1 ? "transaction" : "transactions"}</small></div>
    <div className={s.ledgerTotal}><b className={!total ? undefined : rent ? s.gain : s.loss}>
      {total ? rent ? "+" : "−" : ""}{money.format(total)}</b>{rent && <span>of {money.format(assessment.targetRent)} target</span>}</div>
    {rows.map(t => <LedgerRow key={t.id} transaction={t}/>)}
    {!rows.length && <p className={s.muted}>No recorded transactions this month.</p>}
    {ignored.length > 0 && <details className={s.ignoredRows}><summary>{ignored.length} ignored {ignored.length === 1 ? "transaction" : "transactions"}</summary>
      {ignored.map(t => <LedgerRow key={t.id} transaction={t}/>)}</details>}
  </section>;
}
