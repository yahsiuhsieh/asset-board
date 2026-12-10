type Kind = "exception" | "warning";

export function ReportIssueNumber({ kind, count }: { kind: Kind; count: number }) {
  const color = kind === "exception"
    ? "text-red-700 dark:text-red-300"
    : "text-yellow-800 dark:text-yellow-300";
  return <span data-count-kind={kind} className={count > 0 ? color : undefined}>{count}</span>;
}

export function ReportIssueCounts({ exceptions, warnings, hideZero = false }: {
  exceptions: number; warnings: number; hideZero?: boolean;
}) {
  const showExceptions = !hideZero || exceptions > 0;
  const showWarnings = !hideZero || warnings > 0;
  if (!showExceptions && !showWarnings) return null;
  return <span className="inline-flex flex-wrap items-baseline gap-x-2 text-sm">
    {showExceptions && <span>Exceptions <ReportIssueNumber kind="exception" count={exceptions}/></span>}
    {showExceptions && showWarnings && <span aria-hidden="true">·</span>}
    {showWarnings && <span>Warnings <ReportIssueNumber kind="warning" count={warnings}/></span>}
  </span>;
}
