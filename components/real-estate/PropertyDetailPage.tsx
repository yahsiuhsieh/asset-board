import Link from "next/link";
import {
  ArrowLeft,
  ChartNoAxesCombined,
  Home,
  ArrowRight,
  MapPin,
  TrendingUp,
  Wallet
} from "lucide-react";

import { FinancialDetails } from "./FinancialDetails";
import {
  calculateMonthlyNetCashFlow,
  calculatePropertyEquity
} from "@/lib/calculations";
import { getMonthlyDataCoverageAssessment } from "@/lib/real-estate-data-coverage";
import { getExternalMapUrl } from "@/lib/maps";
import { getPropertyAnnualQualityResult } from "@/lib/real-estate-annual-quality";
import type { RealEstateAssetDetail } from "@/types/wealth";
import { PropertyPageNav, type PropertySection } from "./PropertyPageNav";
import { MonthlyReviewWorkspace } from "./MonthlyReviewWorkspace";
import { MonthlyReviewSidebar } from "./MonthlyReviewSidebar";
import { PropertyAnnualReportIssues } from "./PropertyAnnualReportIssues";
import { PropertyValueEquityChart } from "./PropertyHistoryCharts";
import { PortfolioYearSelect } from "./PortfolioYearSelect";
import { MonthlyCashFlowChart } from "./MonthlyCashFlowChart";
import { getMonthlyCashFlowBreakdown, getPropertyValueEquitySeries } from "@/lib/real-estate-history";
import type { PortfolioScene } from "@/lib/portfolio-scenes";
import { getMonthlyReviewAssessment } from "@/lib/real-estate-monthly-review";
import s from "./detail.module.css";
import { PropertySettingsLink } from "./PropertySettingsLink";
import { PropertyImage } from "./PropertyImage";

interface PropertyDetailPageProps {
  section: PropertySection;
  scene: PortfolioScene | null;
  annualReportYear: string;
  annualReportYears: string[];
  reviewMonth: string;
  requestedPerformanceYear?: string;
  property: RealEstateAssetDetail;
  propertyOptions: Array<Pick<RealEstateAssetDetail, "address" | "id" | "name">>;
}

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0
});

function formatCurrency(value: number): string {
  return currencyFormatter.format(value);
}

function getRentalStatusLabel(status: RealEstateAssetDetail["rentalStatus"]): string {
  return status === "vacant" ? "Vacant" : "Rented";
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

export function PropertyDetailPage({
  section,
  scene,
  annualReportYear,
  annualReportYears,
  reviewMonth,
  requestedPerformanceYear,
  property,
  propertyOptions,
}: PropertyDetailPageProps) {
  const coverPhoto = property.coverPhoto;
  const externalMapUrl = getExternalMapUrl(property.address);

  return (
    <div className={s.page} data-testid="property-detail-page">
      <div className={s.crumb}>
        <Link href={{ pathname: "/real-estate", query: { annualReportYear } }}><ArrowLeft size={15}/> Property portfolio</Link>
        <span aria-hidden="true">/</span><h1>Property overview</h1>
      </div>
      <section className={s.hero}>
        {scene ? <svg className={s.sceneImage} role="img" aria-label={`Aerial view of ${property.name}`}
          viewBox={`0 0 ${1000 * scene.aspect} 1000`} preserveAspectRatio="xMidYMid slice">
          <image href={scene.src} width={1000 * scene.aspect} height={1000}/>
          <circle cx={1000 * scene.aspect * scene.x} cy={1000 * scene.y} r={12} stroke="white" strokeWidth={4} fill="#487aae"/>
        </svg> : <PropertyImage alt={property.name} className={s.heroImage} priority src={coverPhoto?.signedUrl}/>}
        <div className={s.scrim}/>
        <div className={s.identity}><span className={s.badge}>{getRentalStatusLabel(property.rentalStatus)}</span>
          <h2>{property.name}</h2>
          <a href={externalMapUrl} rel="noreferrer" target="_blank"><MapPin size={16}/>{property.address} ↗</a>
        </div>
        {scene && <small className={s.credit}>{scene.credit}</small>}
        <PropertySettingsLink assetId={property.id} section={section}/>
      </section>
      <PropertyPageNav assetId={property.id} section={section}/>
      {section === "performance" && <PerformanceSection property={property} annualReportYear={annualReportYear}
        annualReportYears={annualReportYears} reviewMonth={reviewMonth} requestedPerformanceYear={requestedPerformanceYear}/>}
      {section === "monthly-review" && <section key={section} className={s.pageBody} id="monthly-review">
        <MonthlyReviewWorkspace
          assessment={getMonthlyReviewAssessment(property, reviewMonth)}
          coverage={getMonthlyDataCoverageAssessment(property, reviewMonth)}
          property={property}
          propertyOptions={propertyOptions}
        />
      </section>}

      {section === "financial-details" && <div key={section} className={s.pageBody}>
        <FinancialDetails property={property} equity={calculatePropertyEquity(property)} netCashFlow={calculateMonthlyNetCashFlow(property)}/>
      </div>}
    </div>
  );
}

function PerformanceSection({ property, annualReportYear, annualReportYears, reviewMonth: month, requestedPerformanceYear }:
  Pick<PropertyDetailPageProps, "property" | "annualReportYear" | "annualReportYears" | "reviewMonth" | "requestedPerformanceYear">) {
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
          <MonthlyReviewSidebar as="section" label="Monthly review summary" className={s.review}>
            <div className={s.spread}><strong>Monthly review</strong><small>{monthLabel}</small></div>
            <p>Rent collected</p><div className={s.collection}>{formatCurrency(review.rentCollected)} <small>of {formatCurrency(review.targetRent)}</small></div>
            <div className={s.track}><i style={{width:collected+"%"}}/></div>
            <Link className={s.reviewLink} href={{ pathname: `/real-estate/${property.id}/monthly-review`, query: { reviewMonth: month, annualReportYear, performanceYear: year } }}>Open monthly review <ArrowRight size={15}/></Link>
            <PropertyAnnualReportIssues performanceYear={year} annualReportYear={annualReportYear} annualReportYears={annualReportYears} qualityResult={getPropertyAnnualQualityResult(property, annualReportYear)}/>
          </MonthlyReviewSidebar>
          <div className={s.capital}><PropertyValueEquityChart key={year} year={year} points={history.filter(p => p.date.startsWith(year + "-"))}/></div>
        </div>
      </section>
      </div>;
}
