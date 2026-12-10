import type { ReactNode } from "react";
import { CalendarRange, Landmark } from "lucide-react";
import { getDataCoverageRangeDisplay, type RealEstateMonthlyDataCoverageAssessment } from "@/lib/real-estate-data-coverage";
import { ReviewTaskDialog } from "./ReviewTaskDialog";
import s from "./detail.module.css";

const dateLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = (date: string) => dateLabel.format(new Date(date + "T12:00:00Z"));
const dayStates = { covered: "Covered", waiting: "Awaiting coverage", upcoming: "Upcoming" };

export function MonthlyBankCoverage({ assessment, syncControl, today = new Date() }: {
  assessment: RealEstateMonthlyDataCoverageAssessment;
  today?: Date;
  syncControl?: ReactNode;
}) {
  const { accounts, reviewMonth, startDate, endDate, status } = assessment;
  const todayKey = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
  const month = monthLabel.format(new Date(startDate + "T12:00:00Z"));
  const days = Array.from({ length: Number(endDate.slice(-2)) }, (_, index) => {
    const date = reviewMonth + "-" + String(index + 1).padStart(2, "0");
    const covered = accounts.length > 0 && accounts.every(account =>
      account.syncedStartDate && account.syncedEndDate && account.syncedStartDate <= date && date <= account.syncedEndDate);
    return { date, state: date > todayKey ? "upcoming" : covered ? "covered" : "waiting" } as const;
  });
  const coveredDays = days.filter(day => day.state === "covered").length;
  const todayIndex = days.findIndex(day => day.date === todayKey);
  const timeline = accounts.length > 0 && status !== "needs_reconnect";
  const summary = timeline ? coveredDays + " of " + days.length + " days" : status === "needs_reconnect" ? "Reconnect required" : "No bank coverage";
  return <section className={s.coverageBand} aria-label="Bank coverage">
    <div><div className={s.taskHeading}><Landmark size={19}/><h3>Bank coverage</h3></div>
      <p className={s.taskCaption}><strong>{summary}</strong>{timeline && " covered"}</p></div>
    {timeline ? <div className={s.timeline}>
      <div className={s.timeHeader}><b>{month}</b><div>{(Object.keys(dayStates) as Array<keyof typeof dayStates>).filter(state =>
        days.some(day => day.state === state)).map(state => <span key={state}><i data-state={state}/>{dayStates[state]}</span>)}</div></div>
      <div className={s.dayStrip} role="img" aria-label={month + ", " + summary + " covered"}>
        {days.map(day => <i key={day.date} data-state={day.state} data-today={day.date === todayKey} title={dayLabel(day.date) + " · " + dayStates[day.state]}/>)}
      </div>
      <div className={s.dayLabels}><span>{dayLabel(startDate)}</span>
        {todayIndex >= 3 && todayIndex < days.length - 3 && <b style={{left: ((todayIndex + 0.5) / days.length * 100) + "%"}}>{dayLabel(todayKey)}</b>}
        <span>{dayLabel(endDate)}</span></div>
    </div> : <p className={s.taskCaption}>{status === "needs_reconnect" ? "Reconnect the affected account in bank settings." : "No bank account is linked to this property."}</p>}
    <ReviewTaskDialog label="View coverage" title={month + " bank coverage"} icon={<CalendarRange size={16}/>} variant="soft">
      <p className={s.taskCaption}>{timeline ? summary + " covered across all linked accounts." : summary}</p>
      {accounts.map(account => {
        const range = getDataCoverageRangeDisplay({account, startDate, endDate});
        const missing = range.missingRanges.filter(r => r.startDate <= todayKey)
          .map(r => dayLabel(r.startDate) + " – " + dayLabel(r.endDate < todayKey ? r.endDate : todayKey));
        return <div className={s.accountRow} key={account.connectionId}>
          <strong>{[account.institutionName, account.accountName].filter(Boolean).join(" · ")} {account.lastFour && "••" + account.lastFour}</strong>
          <p>{account.status === "needs_reconnect" ? "Reconnect account to check coverage" : missing.length ? "Awaiting coverage: " + missing.join(", ") :
            account.status === "complete" ? "Full month covered" : todayKey < startDate ? "Upcoming month" : "Covered through " + dayLabel(todayKey)}</p>
          <small>{account.lastSyncedAt ? "Last checked " + new Date(account.lastSyncedAt).toLocaleString("en-US") : "Not synced yet"}</small>
        </div>;
      })}
      {syncControl && <div className={s.coverageSync}>{syncControl}</div>}
    </ReviewTaskDialog>
  </section>;
}
