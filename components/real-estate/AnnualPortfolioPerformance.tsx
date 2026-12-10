import { useState, type CSSProperties } from "react";
import type { PortfolioAnnualReportModel } from "@/lib/real-estate-annual-report";
import { formatMoney, signedMoney } from "./AnnualReportOverview";
import s from "./annual-performance.module.css";

const axisMoney = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", notation: "compact", maximumSignificantDigits: 3
});
const share = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1, minimumFractionDigits: 1 });

function AnnualFinancialFlow({ total }: { total: PortfolioAnnualReportModel["statement"]["totalRow"] }) {
  const steps = [
    { label: "Rent collected", start: 0, end: total.rentCollected, value: total.rentCollected },
    { label: "Operating expenses", start: total.rentCollected, end: total.noi, value: -total.totalOperatingExpenses },
    { label: "Debt service", start: total.noi, end: total.cashFlowAfterDebtService, value: -total.scheduledDebtService },
    { label: "Cash flow after debt", start: 0, end: total.cashFlowAfterDebtService, value: total.cashFlowAfterDebtService }
  ];
  const ends = steps.map(step => step.end);
  const magnitude = Math.max(0.01, ...ends.map(Math.abs));
  const unit = 10 ** (Math.floor(Math.log10(magnitude)) - 1);
  const high = Math.ceil(Math.max(0, ...ends) / unit) * unit;
  const low = Math.floor(Math.min(0, ...ends) / unit) * unit;
  const range = high - low || 1;
  const position = (value: number) => 100 * (value - low) / range;
  const top = low + range;
  const ticks = [top, low < 0 && high > 0 ? 0 : low + range / 2, low];

  return <section className={s.block}>
    <h3>Annual financial flow</h3>
    <div className={s.waterfall}>
      <div className={s.guides} aria-hidden="true">
        {ticks.map(tick => <div key={tick} className={s.guide} data-zero={tick === 0}
          style={{ bottom: position(tick) + "%" }}><span>{axisMoney.format(tick)}</span></div>)}
      </div>
      {steps.map(({ label, start, end, value }, index) => {
        const final = index === steps.length - 1;
        const style = {
          "--start": position(Math.min(start, end)) + "%",
          "--length": Math.abs(end - start) / range * 100 + "%",
          "--balance": position(end) + "%",
          "--zero": position(0) + "%"
        } as CSSProperties;
        return <div className={s.step} data-final={final} style={style} key={label}>
          <div className={s.stepPlot} data-has-loss={low < 0} aria-hidden="true">
            <i className={s.flowBar} data-direction={Math.sign(value)}/>
            {!final && <i className={s.connector}/>}
          </div>
          <div className={s.stepCaption}><span>{label}</span><span data-tone={Math.sign(value)}>{signedMoney(value)}</span></div>
        </div>;
      })}
    </div>
  </section>;
}

type Properties = PortfolioAnnualReportModel["propertyScorecards"];

function RentCollection({ properties }: { properties: Properties }) {
  const maximum = Math.max(1, ...properties.flatMap(p => [p.expectedRent, p.rentCollected]));
  return <section className={s.block}>
    <div className={s.sectionHeading}><h3>Rent collection</h3>
      <span className={s.key}><i/>Collected <b/>Expected</span></div>
    {properties.map(p => <div className={s.rentRow} key={p.propertyId}>
      <div><strong>{p.propertyName}</strong><small>{p.rentalIncomeTransactionCount} transactions</small></div>
      <div className={s.rentChart}>
        <div className={s.bullet} aria-hidden="true"><i style={{ width: p.rentCollected / maximum * 100 + "%" }}/>
          <b style={{ left: p.expectedRent / maximum * 100 + "%" }}/></div>
        <div className={s.chartLabels}><span>Collected {formatMoney(p.rentCollected)}</span><span>Expected {formatMoney(p.expectedRent)}</span></div>
      </div>
      <div className={s.difference}><span>vs. expected </span><strong data-tone={Math.sign(p.rentVariance)}>{signedMoney(p.rentVariance)}</strong>
        <small>{p.rentCollectionRate == null ? "Collection rate N/A" : share.format(p.rentCollectionRate) + " collected"}</small></div>
    </div>)}
    {!properties.length && <p>No properties available for comparison.</p>}
  </section>;
}

function PropertyExpenses({ properties }: { properties: Properties }) {
  const maximum = Math.max(1, ...properties.map(p => p.totalOperatingExpenses));
  return <>{properties.map(p => <div className={s.propertyExpense} key={p.propertyId}>
    <div><strong>{p.propertyName}</strong><small>{p.expenseTransactionCount} transactions</small></div>
    <div><div className={s.expenseValue}><span>{formatMoney(p.totalOperatingExpenses)}</span>
      <small>{p.expenseRatio == null ? "Expense ratio N/A" : share.format(p.expenseRatio) + " of rent collected"}</small></div>
      <div className={s.bullet} aria-hidden="true"><i style={{width: p.totalOperatingExpenses / maximum * 100 + "%"}}/></div>
    </div>
  </div>)}{!properties.length && <p>No properties available for comparison.</p>}</>;
}

function ExpenseBreakdown({ report }: { report: PortfolioAnnualReportModel }) {
  const [view, setView] = useState<"category" | "property">("category");
  const rows = report.expenseCategoryRows.filter(row => row.amount > 0).sort((a, b) => b.amount - a.amount);
  let end = 0;
  const segments = rows.map(row => {
    const start = end;
    end += (row.shareOfExpenses ?? 0) * 100;
    return { category: row.category, start, end };
  });
  const stops = segments.map(({ category, start, end }) => `var(--${category}) ${start}% ${end}%`).join(", ");
  return <section className={`${s.block} ${s.expenseBlock}`}>
    <div className={s.sectionHeading}><h3>Expense breakdown</h3>
      <div className={s.switch} role="group" aria-label="Expense breakdown views">
        {(["category", "property"] as const).map(option => <button type="button" key={option} aria-pressed={option === view}
          onClick={() => setView(option)}>By {option}</button>)}
      </div>
    </div>
    <div className={s.expenseView} hidden={view !== "category"}>
      <h4 className={s.printHeading}>By category</h4>
    {rows.length ? <div className={s.breakdown}>
      <div className={s.expenseFigure} style={{ "--stops": stops } as CSSProperties}>
        <svg className={s.printRing} viewBox="0 0 100 100" aria-hidden="true">
          {segments.map(({ category, start, end }) =>
            <circle key={category} cx="50" cy="50" r="44" fill="none" pathLength="100"
              stroke={`var(--${category})`} strokeWidth="12" transform="rotate(-90 50 50)"
              strokeDasharray={`${end - start} ${100 - (end - start)}`} strokeDashoffset={-start}/>)}
        </svg>
        <div className={s.expenseTotal}><span>Total</span>{formatMoney(report.statement.totalRow.totalOperatingExpenses)}</div>
      </div>
      <table className={s.legend} aria-label="Expense category breakdown">
        <thead><tr><th scope="col">Category</th><th scope="col">Amount</th><th scope="col">Share</th><th scope="col">Transactions</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.category}>
          <th scope="row" title={`${row.transactionCount} ${row.transactionCount === 1 ? "transaction" : "transactions"}`}><i className={s.swatch} style={{ background: `var(--${row.category})` }}/>{row.label}</th>
          <td>{formatMoney(row.amount)}</td><td>{row.shareOfExpenses == null ? "N/A" : share.format(row.shareOfExpenses)}</td><td>{row.transactionCount}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p>No expense transactions recorded for this report period.</p>}</div>
    <div className={s.expenseView} hidden={view !== "property"}>
      <h4 className={s.printHeading}>By property</h4>
      <div className={s.propertyExpenseList}><PropertyExpenses properties={report.propertyScorecards}/></div></div>
  </section>;
}

const propertyMetrics = ["Rent collected", "Operating expenses", "NOI", "Cash flow after debt"];

function PropertyComparison({ properties }: { properties: PortfolioAnnualReportModel["propertyScorecards"] }) {
  const rows = properties.map(property => ({
    id: property.propertyId, name: property.propertyName,
    values: [property.rentCollected, -property.totalOperatingExpenses, property.noi, property.cashFlowAfterDebtService]
  }));
  const maximum = Math.max(0, ...rows.flatMap(row => row.values.map(Math.abs))) || 1;
  return <section className={s.block}>
    <h3>Property NOI and cash flow</h3>
    {rows.length ? <table className={s.properties} aria-label="Property NOI and cash flow">
      <thead><tr><th scope="col">Property</th>{propertyMetrics.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}>
        <th scope="row">{row.name}</th>
        {row.values.map((value, i) => <td key={propertyMetrics[i]} data-tone={Math.sign(value)}>
          <small aria-hidden="true">{propertyMetrics[i]}</small>
          <span>{signedMoney(value)}</span>
          <div className={s.track} aria-hidden="true"><i style={{ width: Math.abs(value) / maximum * 100 + "%" }}/></div>
        </td>)}
      </tr>)}</tbody>
    </table> : <p>No properties available for comparison.</p>}
  </section>;
}

export function AnnualPortfolioPerformance({ report }: { report: PortfolioAnnualReportModel }) {
  return <div className={s.performance}>
    <AnnualFinancialFlow total={report.statement.totalRow}/>
    <RentCollection properties={report.propertyScorecards}/>
    <ExpenseBreakdown report={report}/>
    <PropertyComparison properties={report.propertyScorecards}/>
  </div>;
}
