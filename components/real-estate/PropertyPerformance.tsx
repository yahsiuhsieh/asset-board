import Link from "next/link";
import { ArrowRight, ChartNoAxesCombined, Home, TrendingUp, Wallet } from "lucide-react";
import { calculateMonthlyNetCashFlow, calculatePropertyEquity } from "@/lib/calculations";
import { getPropertyAnnualQualityResult } from "@/lib/real-estate-annual-quality";
import { getMonthlyCashFlowBreakdown, getPropertyValueEquitySeries } from "@/lib/real-estate-history";
import { getMonthlyReviewAssessment } from "@/lib/real-estate-monthly-review";
import type { RealEstateAssetDetail } from "@/types/wealth";
import { MonthlyReviewSidebar } from "./MonthlyReviewSidebar";
import { PropertyAnnualReportIssues } from "./PropertyAnnualReportIssues";
import { PropertyValueEquityChart } from "./PropertyHistoryCharts";
import { PortfolioYearSelect } from "./PortfolioYearSelect";
import { MonthlyCashFlowChart } from "./MonthlyCashFlowChart";
import s from "./detail.module.css";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0
});

function formatCurrency(value: number): string {
  return currencyFormatter.format(value);
}

function MetricTile({
  title,
  value,
  icon: Icon,
  description,
  tone = "neutral"
}: {
  title: string;
  value: string;
  icon: typeof Home;
  description?: string;
  tone?: "neutral" | "positive" | "negative";
}) {
  return <div className={s.kpi} title={description}>
    <span><Icon size={16}/>{title}</span><strong className={tone === "positive" ? s.gain : tone === "negative" ? s.loss : undefined}>{value}</strong>
  </div>;
}

export function PropertyPerformance({ property, annualReportYear, annualReportYears, reviewMonth: month, requestedPerformanceYear }: {
  property: RealEstateAssetDetail;
  annualReportYear: string;
  annualReportYears: string[];
  reviewMonth: string;
  requestedPerformanceYear?: string;
}) {
  const netCashFlow = calculateMonthlyNetCashFlow(property);
  const equity = calculatePropertyEquity(property);
  const cashFlow = getMonthlyCashFlowBreakdown(property.snapshots, property.propertyTransactions, property);
  const history = getPropertyValueEquitySeries(property);
  const performanceYears = Array.from(new Set([...cashFlow, ...history].map(p => p.date.slice(0, 4)))).sort().reverse();
  const year = requestedPerformanceYear && performanceYears.includes(requestedPerformanceYear)
    ? requestedPerformanceYear : performanceYears[0];
  const review = getMonthlyReviewAssessment(property, month);
  const monthLabel = new Date(month + "-01T12:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  const collected = review.targetRent > 0 ? Math.min(100, 100 * review.rentCollected / review.targetRent) : 0;

  return <div key="performance" className={s.pageBody}>
      <section className={s.metrics} aria-label="Property metrics">
        <MetricTile icon={Home} title="Current Value" value={formatCurrency(property.currentMarketValue)}/>
        <MetricTile icon={Wallet} title="Equity" value={formatCurrency(equity)}/>
        <MetricTile icon={TrendingUp} title="Estimated monthly cash flow" description="Monthly target rent minus the mortgage payment and recorded expenses for the current month." tone={netCashFlow>0?"positive":netCashFlow<0?"negative":"neutral"} value={(netCashFlow>0?"+":"")+formatCurrency(netCashFlow)}/>
        <MetricTile icon={ChartNoAxesCombined} title="Monthly rent" value={formatCurrency(property.monthlyRent)}/>
      </section>
      <section id="performance" aria-labelledby="performance-title"><div className={s.performanceHeading}><h2 className={s.sectionTitle} id="performance-title">Performance Trends</h2>
          <PortfolioYearSelect year={year} years={performanceYears} parameter="performanceYear"/>
        </div>
        <div className={s.deck}>
          <MonthlyCashFlowChart key={property.id + year} year={year} points={cashFlow.filter(p => p.date.startsWith(year + "-"))}/>
          <div className={s.capital}><PropertyValueEquityChart key={year} year={year} points={history.filter(p => p.date.startsWith(year + "-"))}/></div>
          <MonthlyReviewSidebar as="section" label="Monthly review summary" className={s.review}>
            <div className={s.spread}><strong>Monthly review</strong><small>{monthLabel}</small></div>
            <p>Rent collected</p><div className={s.collection}>{formatCurrency(review.rentCollected)} <small>of {formatCurrency(review.targetRent)}</small></div>
            <div className={s.track}><i style={{width:collected+"%"}}/></div>
            <Link className={s.reviewLink} href={{ pathname: `/real-estate/${property.id}/monthly-review`, query: { reviewMonth: month, annualReportYear, performanceYear: year } }}>Open monthly review <ArrowRight size={15}/></Link>
            <PropertyAnnualReportIssues performanceYear={year} annualReportYear={annualReportYear} annualReportYears={annualReportYears} qualityResult={getPropertyAnnualQualityResult(property, annualReportYear)}/>
          </MonthlyReviewSidebar>
        </div>
      </section>
      </div>;
}
