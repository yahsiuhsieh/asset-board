import type { ReactNode } from "react";
import { ChartNoAxesCombined, Landmark, Wallet, type LucideIcon } from "lucide-react";

import {
  calculateAnnualNOI, calculateCapRate, calculateCashOnCashReturn, calculateExpenseRatio,
  calculateMonthlyNOI, calculateTotalReturnSincePurchase, calculateTotalReturnSincePurchaseAmount
} from "@/lib/calculations";
import { getCurrentMonth } from "@/lib/months";
import { getRecordedExpensesForMonth } from "@/lib/real-estate-expenses";
import type { RealEstateAssetDetail } from "@/types/wealth";
import { FinancialMetricLabel } from "./FinancialMetricLabel";
import { MetricBenchmarkInfo, type MetricBenchmarkType } from "./MetricBenchmarkBand";
import detail from "./detail.module.css";
import s from "./financial.module.css";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });
const monthName = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

function signed(value: number, format: Intl.NumberFormat) {
  return (value > 0 ? "+" : "") + format.format(value);
}

function tone(value: number | null) {
  if (value === null || value === 0) return undefined;
  return value > 0 ? detail.gain : detail.loss;
}

function Heading({ icon: Icon, title, date }: { icon: LucideIcon; title: string; date?: string }) {
  return <div className={s.heading}>
    <span className={s.icon}><Icon size={19} aria-hidden="true"/></span>
    <h3>{title}</h3>{date && <time dateTime={date}>{monthName.format(new Date(date + "-01T12:00:00Z"))}</time>}
  </div>;
}

function Metric({ label, description, benchmark, benchmarkValue, children }: {
  label: string; description: string; benchmark?: MetricBenchmarkType; benchmarkValue?: number | null; children: ReactNode;
}) {
  return <div>
    <dt><FinancialMetricLabel label={label} hasBenchmark={Boolean(benchmark)}>
      <p>{description}</p>
      {benchmark && <MetricBenchmarkInfo metric={benchmark} value={benchmarkValue ?? null}/>}
    </FinancialMetricLabel></dt>
    <dd>{children}</dd>
  </div>;
}

export function FinancialDetails({ property, equity, netCashFlow }: {
  property: RealEstateAssetDetail; equity: number; netCashFlow: number;
}) {
  const month = getCurrentMonth();
  const cap = calculateCapRate(property);
  const expenses = calculateExpenseRatio(property);
  const cashReturn = calculateCashOnCashReturn(property);
  const amount = calculateTotalReturnSincePurchaseAmount(property);
  const ratio = calculateTotalReturnSincePurchase(property);
  const missingReturn = property.cashInvested <= 0 ? "Needs cash invested" : !property.purchasedAt ? "Needs purchase date" : "N/A";

  return <section className={s.details} id="financial-details" aria-labelledby="financial-title">
    <h2 className={s.title} id="financial-title">Financial Details</h2>
    <div className={s.grid}>
      <section className={s.card + " " + s.returns}>
        <Heading title="Investment performance" icon={ChartNoAxesCombined}/>
        <dl className={s.feature}>
          <Metric label="Total return since purchase" description="Current equity plus cumulative cash flow after debt service, minus cash invested.">
            {amount !== null && ratio !== null
              ? <><strong className={tone(amount)}>{signed(amount, money)}</strong>
                  <span className={s.rateBadge + " " + (tone(ratio) ?? "")}>{signed(ratio, percent)}</span></>
              : <span className={s.missing}>{missingReturn}</span>}
          </Metric>
        </dl>
        <dl className={s.rates}>
          <Metric label="Cap rate" description={cap === null ? "Requires a property valuation." : "Annualized net operating income divided by current property value."} benchmark="capRate" benchmarkValue={cap}>
            {cap === null ? "—" : percent.format(cap)}
          </Metric>
          <Metric label="Expense ratio of target rent" description={expenses === null ? "Requires a monthly rent target." : "Average monthly operating expenses so far this year as a percentage of target monthly rent."} benchmark="expenseRatio" benchmarkValue={expenses}>
            {expenses === null ? "—" : percent.format(expenses)}
          </Metric>
          <Metric label="Cash-on-cash return" description={cashReturn === null ? "Cash invested must be greater than zero." : "Annual cash flow after debt service divided by cash invested."} benchmark="cashOnCashReturn" benchmarkValue={cashReturn}>
            {cashReturn === null ? "—" : <span className={tone(cashReturn)}>{signed(cashReturn, percent)}</span>}
          </Metric>
        </dl>
        <dl className={s.rows}>
          <Metric label="Estimated monthly NOI" description="Target monthly rent minus this month’s recorded operating expenses. Excludes mortgage payments.">{money.format(calculateMonthlyNOI(property))}</Metric>
          <Metric label="Annualized net operating income" description="Subtract average monthly operating expenses so far this year from target monthly rent. Multiply the result by 12.">{money.format(calculateAnnualNOI(property))}</Metric>
        </dl>
      </section>
      <section className={s.card}>
        <Heading title="Monthly financials" icon={Wallet} date={month}/>
        <dl className={s.feature}>
          <Metric label="Estimated monthly cash flow" description="Target monthly rent minus the scheduled mortgage payment and recorded expenses for this month.">
            <strong className={tone(netCashFlow)}>{signed(netCashFlow, money)}</strong>
          </Metric>
        </dl>
        <p className={s.caption}>Based on target rent and recorded expenses.</p>
        <dl className={s.rows + " " + s.monthRows}>
          <Metric label="Target monthly rent" description="Rent you expect to collect each month.">{money.format(property.monthlyRent)}</Metric>
          <Metric label="Monthly mortgage payment" description="Expected monthly mortgage payment.">{money.format(property.monthlyMortgage)}</Metric>
          <Metric label="Recorded expenses" description="Total expenses posted this month.">{money.format(getRecordedExpensesForMonth(property.propertyTransactions, month))}</Metric>
        </dl>
      </section>
    </div>
    <section className={s.card + " " + s.value}>
      <Heading title="Value & debt" icon={Landmark}/>
      <div className={s.capital}>
        <dl className={s.feature}><Metric label="Equity" description="Current value minus the remaining mortgage balance."><strong>{money.format(equity)}</strong></Metric></dl>
        <dl className={s.rows}>
          <Metric label="Current value" description="Latest stored market value for this property.">{money.format(property.currentMarketValue)}</Metric>
          <Metric label="Mortgage balance" description="Amount you still owe on the mortgage.">{money.format(property.remainingMortgageBalance)}</Metric>
        </dl>
        <dl className={s.rows}>
          <Metric label="Purchase price" description="Original amount paid for the property.">{money.format(property.purchasePrice)}</Metric>
          <Metric label="Cash invested" description="Net owner cash still invested in the property.">{money.format(property.cashInvested)}</Metric>
        </dl>
      </div>
    </section>
  </section>;
}
