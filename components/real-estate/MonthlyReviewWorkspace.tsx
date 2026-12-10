"use client";

import { useActionState, useEffect, useTransition, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, CircleDot, Clock3, Lock, RotateCcw, SquarePen, Search, ReceiptText } from "lucide-react";

import {
  closeMonthlyReview,
  reopenMonthlyReview,
  type RealEstateActionState
} from "@/app/actions/real-estate";
import { Button } from "@/components/ui/button";
import { ReviewMonthSelector } from "./ReviewMonthSelector";
import { ClosedMonthLedger } from "./ClosedMonthLedger";
import s from "./detail.module.css";
import {
  getDataCoverageRangeDisplay,
  isMonthlyDataCoverageCloseBlocked,
  type RealEstateMonthlyDataCoverageAssessment
} from "@/lib/real-estate-data-coverage";
import type {
  MonthlyReviewAssessment,
  MonthlyReviewSubstatus
} from "@/lib/real-estate-monthly-review";
import { cn } from "@/lib/utils";
import type { RealEstateAssetDetail } from "@/types/wealth";
import { ExpenseTransactionManager } from "./ExpenseTransactionManager";
import { RentCollectionManager } from "./RentCollectionManager";
import { MonthlyReviewSidebar } from "./MonthlyReviewSidebar";
import { BankSyncForm } from "./BankSyncForm";
import { MonthlyBankCoverage } from "./MonthlyBankCoverage";
import { ReviewTaskDialog } from "./ReviewTaskDialog";

const initialActionState: RealEstateActionState = {
  status: "idle",
  message: ""
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

function CloseMonthButton({ disabled, month }: { disabled: boolean; month: string }) {
  const { pending } = useFormStatus();
  return <button className={s.closeAction} disabled={disabled || pending} type="submit">
    <Lock size={15}/>{pending ? "Closing…" : "Close " + month}
  </button>;
}

function ReopenMonthButton() {
  const { pending } = useFormStatus();

  return (
    <Button disabled={pending} type="submit" variant="secondary">
      <RotateCcw className="h-4 w-4" />
      {pending ? "Reopening" : "Reopen Month"}
    </Button>
  );
}

function SubstatusBadge({
  label,
  status
}: {
  label?: string;
  status: MonthlyReviewSubstatus;
}) {
  const isReady = status === "ready";

  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold",
        isReady
          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/35 dark:text-emerald-300"
          : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-300"
      )}
    >
      {isReady ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
      {label && label + ": "}{isReady ? "Ready" : "Needs review"}
    </span>
  );
}

function CheckRow({ label, children, tone }: { label: string; children: ReactNode; tone: "ready" | "warning" | "waiting" }) {
  const Icon = tone === "ready" ? CheckCircle2 : tone === "warning" ? CircleDot : Clock3;
  return <div className={s.checkRow}>{label}<span data-tone={tone}><Icon size={15}/>{children}</span></div>;
}

export function MonthlyReviewStatusPanel({
  assessment,
  closeAction,
  closeState,
  coverage,
  reopenAction,
  reopenState,
  monthName
}: {
  assessment: MonthlyReviewAssessment;
  closeAction: (formData: FormData) => void;
  closeState: RealEstateActionState;
  coverage: RealEstateMonthlyDataCoverageAssessment;
  reopenAction: (formData: FormData) => void;
  reopenState: RealEstateActionState;
  monthName: string;
}) {
  const isReviewClosed = assessment.status === "closed";
  const blocked = isMonthlyDataCoverageCloseBlocked(coverage);
  const ready = assessment.isReadyToClose && !blocked;

  const noDebitsToClassify = assessment.expenseStatus === "ready"
    && assessment.recordedExpenseCount === 0 && assessment.ignoredExpenseCount === 0
    && !coverage.accounts.some(account => getDataCoverageRangeDisplay({
      account, startDate: coverage.startDate, endDate: coverage.endDate
    }).hasSyncedCoverage);

  if (isReviewClosed) {
    return <MonthlyReviewSidebar label="Month close" className={s.ledgerPanel}>
      <div className={s.ledgerHeading}><h3>Month close</h3><span className={s.closedBadge}><Lock size={12}/>Closed</span></div>
      {assessment.closedAt && <p className={s.closeDate}>Closed {new Date(assessment.closedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</p>}
      <div className={s.closeLine}>Rent <SubstatusBadge status={assessment.rentStatus}/></div>
      <div className={s.closeLine}>Expenses {noDebitsToClassify ? <span>No debits to classify</span> : <SubstatusBadge status={assessment.expenseStatus}/>}</div>
      <div className={s.closeLine}>Open rent credits <b>{assessment.unclassifiedRentCreditCount}</b></div>
      <div className={s.closeLine}>Open debits <b>{assessment.unclassifiedExpenseCount}</b></div>
      {assessment.note && <p className={s.closeDate}>{assessment.note}</p>}
      <form action={reopenAction} className={s.reopen}><input type="hidden" name="reviewMonth" value={assessment.reviewMonth}/><ReopenMonthButton/></form>
      {reopenState.message && <p role="status">{reopenState.message}</p>}
    </MonthlyReviewSidebar>;
  }
  const monthEnd = new Date(coverage.endDate + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return <MonthlyReviewSidebar label="Month close" className={s.monthClose}>
    <div className={s.taskHeading}><h3>Month close</h3><Lock size={16}/></div>
    <CheckRow label="Rent" tone={assessment.rentStatus === "ready" ? "ready" : "warning"}>
      {assessment.rentStatus === "ready" ? "Ready" : "Needs review"}</CheckRow>
    <CheckRow label="Expenses" tone={noDebitsToClassify ? "waiting" : assessment.expenseStatus === "ready" ? "ready" : "warning"}>
      {noDebitsToClassify ? "No debits to classify" : assessment.expenseStatus === "ready" ? "Ready" : "Needs review"}</CheckRow>
    {blocked && <CheckRow label="Bank coverage" tone="warning">{coverage.status === "needs_reconnect" ? "Needs reconnect" : "Missing sync"}</CheckRow>}
    <CheckRow label="Month end" tone={assessment.isReviewMonthComplete ? "ready" : "waiting"}>
      {assessment.isReviewMonthComplete ? "Complete" : "In progress"}</CheckRow>
    <form action={closeAction}>
      <input name="reviewMonth" type="hidden" value={assessment.reviewMonth}/>
      <details className={s.closeNote} open={assessment.note ? true : undefined}>
        <summary><SquarePen size={15}/>{assessment.note ? "Edit close note" : "Add close note"}</summary>
        <textarea aria-label="Close note" name="note" defaultValue={assessment.note ?? ""} placeholder="Optional close note"/>
      </details>
      <CloseMonthButton disabled={!ready} month={monthName}/>
      <p className={s.taskCaption}>{!assessment.isReviewMonthComplete
        ? "Closing is available after " + monthEnd + " once the review is complete."
        : ready ? "Ready to close." : "Resolve the items above before closing this month."}</p>
      {closeState.message && <p role="status">{closeState.message}</p>}
    </form>
  </MonthlyReviewSidebar>;
}

interface MonthlyReviewWorkspaceProps {
  assessment: MonthlyReviewAssessment;
  coverage: RealEstateMonthlyDataCoverageAssessment;
  property: RealEstateAssetDetail;
  propertyOptions: Array<Pick<RealEstateAssetDetail, "address" | "id" | "name">>;
}

function getReviewMonthHref(pathname: string, query: string, month: string): string {
  const params = new URLSearchParams(query);
  params.set("reviewMonth", month);
  return `${pathname}?${params}`;
}

export function MonthlyReviewWorkspace(props: MonthlyReviewWorkspaceProps) {
  const { assessment, coverage } = props;
  const { reviewMonth } = assessment;
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const [loadingMonth, startTransition] = useTransition();

  useEffect(() => {
    const [year, month] = reviewMonth.split("-").map(Number);
    const monthIndex = year * 12 + month - 1;
    for (const index of [monthIndex - 1, monthIndex + 1]) {
      const adjacentYear = Math.floor(index / 12);
      if (adjacentYear < 1 || adjacentYear > 9999) continue;
      const adjacentMonth = `${String(adjacentYear).padStart(4, "0")}-${String(index % 12 + 1).padStart(2, "0")}`;
      router.prefetch(getReviewMonthHref(pathname, query, adjacentMonth));
    }
  }, [pathname, query, reviewMonth, router]);

  return (
    <div>
      <div className={s.monthTitle}>
        <div className={s.taskHeading}><h2>Monthly Review</h2>{assessment.status !== "closed" &&
          <span className={s.openFlag}>{assessment.isReadyToClose && !isMonthlyDataCoverageCloseBlocked(coverage) ? "Ready to close" : "Open"}</span>}</div>
        <ReviewMonthSelector
          onReviewMonthChange={month => {
            if (month === reviewMonth) return;
            startTransition(() => router.replace(getReviewMonthHref(pathname, query, month), { scroll: false }));
          }}
          reviewMonth={reviewMonth}
        />
      </div>
      {loadingMonth && <p className={s.taskCaption} role="status">Loading monthly review…</p>}
      <div aria-busy={loadingMonth} inert={loadingMonth}>
        <MonthlyReviewBody key={reviewMonth} {...props} />
      </div>
    </div>
  );
}

function MonthlyReviewBody({
  assessment,
  coverage,
  property,
  propertyOptions
}: MonthlyReviewWorkspaceProps) {
  const router = useRouter();
  const { reviewMonth } = assessment;
  const [closeState, closeAction] = useActionState(
    closeMonthlyReview.bind(null, property.id),
    initialActionState
  );
  const [reopenState, reopenAction] = useActionState(
    reopenMonthlyReview.bind(null, property.id),
    initialActionState
  );
  const monthName = new Date(coverage.startDate + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  const isReviewClosed = assessment.status === "closed";

  useEffect(() => {
    if (closeState.status !== "idle" || reopenState.status === "success") {
      router.refresh();
    }
  }, [closeState.status, reopenState.status, router]);

  return (
    <>
      {!isReviewClosed && <MonthlyBankCoverage assessment={coverage}
        syncControl={property.bankConnections.some(account => account.provider === "plaid") &&
          <BankSyncForm propertyId={property.id}/>}
      />}
      <div className={isReviewClosed ? s.monthLayout : s.openGrid}>
        <div className={s.monthStack}>
          {isReviewClosed ? <>
            <ClosedMonthLedger assessment={assessment} transactions={property.propertyTransactions} kind="rent"/>
            <ClosedMonthLedger assessment={assessment} transactions={property.propertyTransactions} kind="expenses"/>
          </> : <>
            <RentCollectionManager property={property} assessment={assessment} monthName={monthName}/>
            <section className={s.taskCard}>
              <div className={s.taskHeading}><span className={s.expenseIcon}><ReceiptText size={17}/></span>
                <h3>Expense transactions</h3><small>{assessment.unclassifiedExpenseCount} to classify</small></div>
              <div className={s.taskValue}><b className={assessment.recordedExpenses ? s.loss : undefined}>
                {assessment.recordedExpenses > 0 && "−"}{currencyFormatter.format(assessment.recordedExpenses)}</b><span>recorded this month</span></div>
              <div className={s.taskActions}><p><strong>{assessment.recordedExpenseCount} recorded · {assessment.ignoredExpenseCount} ignored</strong>
                {assessment.missingExpenseCategoryCount ? assessment.missingExpenseCategoryCount + " missing a category." : "Assign posted debits to a property and category."}</p>
                <ReviewTaskDialog label="Find transactions" title="Classify expenses" icon={<Search size={16}/>}>
                  <ExpenseTransactionManager isReviewClosed={false} property={property} propertyOptions={propertyOptions} reviewMonth={reviewMonth}/>
                </ReviewTaskDialog>
              </div>
            </section>
          </>}
        </div>

        <MonthlyReviewStatusPanel
          assessment={assessment}
          closeAction={closeAction}
          closeState={closeState}
          coverage={coverage}
          reopenAction={reopenAction}
          reopenState={reopenState}
          monthName={monthName}
        />
      </div>
    </>
  );
}
