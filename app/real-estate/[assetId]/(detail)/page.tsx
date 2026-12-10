import { notFound } from "next/navigation";
import { PropertyPerformance } from "@/components/real-estate/PropertyPerformance";
import { getCurrentMonth, parseMonthKey } from "@/lib/months";
import { firstParam, type QueryParams } from "@/lib/query-params";
import { getPropertyPageData } from "@/lib/real-estate";
import { getDefaultPortfolioAnnualReportYear, getPortfolioAnnualReportYears } from "@/lib/real-estate-annual-quality";

import { getPropertyPageMetadata } from "../property-metadata";

export function generateMetadata({ params }: { params: Promise<{ assetId: string }> }) {
  return getPropertyPageMetadata(params, "Performance");
}

export default async function PerformancePage({ params, searchParams }: {
  params: Promise<{ assetId: string }>;
  searchParams: Promise<QueryParams>;
}) {
  const [{ assetId }, query] = await Promise.all([params, searchParams]);
  const property = await getPropertyPageData(assetId, "performance");
  if (!property) notFound();

  const annualReportYears = getPortfolioAnnualReportYears([property]);
  const requestedYear = firstParam(query.annualReportYear);
  if (requestedYear && /^[1-9]\d{3}$/.test(requestedYear) && !annualReportYears.includes(requestedYear)) {
    annualReportYears.push(requestedYear);
    annualReportYears.sort((a, b) => b.localeCompare(a));
  }

  return <PropertyPerformance
    property={property}
    reviewMonth={parseMonthKey(firstParam(query.reviewMonth)) ?? getCurrentMonth()}
    requestedPerformanceYear={firstParam(query.performanceYear) ?? requestedYear}
    annualReportYear={getDefaultPortfolioAnnualReportYear(annualReportYears, requestedYear)}
    annualReportYears={annualReportYears}
  />;
}
