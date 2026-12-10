import { notFound } from "next/navigation";

import { PropertyDetailPage } from "@/components/real-estate/PropertyDetailPage";
import { getPropertyPageData, getPropertyOptions } from "@/lib/real-estate";
import {
  getDefaultPortfolioAnnualReportYear,
  getPortfolioAnnualReportYears
} from "@/lib/real-estate-annual-quality";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{
    assetId: string;
    section?: string[];
  }>;
  searchParams?: Promise<{
    annualReportYear?: string | string[];
    reviewMonth?: string | string[];
    performanceYear?: string | string[];
  }>;
}

function getRequestedAnnualReportYear(
  searchParams?: { annualReportYear?: string | string[] }
): string | undefined {
  const value = searchParams?.annualReportYear;

  return Array.isArray(value) ? value[0] : value;
}

function getRequestedReviewMonth(
  searchParams?: { reviewMonth?: string | string[] }
): string | undefined {
  const value = searchParams?.reviewMonth;
  const reviewMonth = Array.isArray(value) ? value[0] : value;

  return reviewMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(reviewMonth) ? reviewMonth : undefined;
}

export default async function RealEstatePropertyPage({
  params,
  searchParams
}: PageProps) {
  const { assetId, section: segments = [] } = await params;
  const section = segments[0] ?? "performance";
  if (segments.length > 1 || (section !== "performance" && section !== "monthly-review" && section !== "financial-details")) notFound();
  const [property, propertyOptions, resolvedSearchParams] = await Promise.all([
    getPropertyPageData(assetId, section),
    section === "monthly-review" ? getPropertyOptions() : [],
    searchParams
  ]);

  if (!property) {
    notFound();
  }

  const annualReportYears = getPortfolioAnnualReportYears([property]);
  const requestedYear = getRequestedAnnualReportYear(resolvedSearchParams);
  // A portfolio year can have no transactions for this particular property.
  if (requestedYear && /^[1-9]\d{3}$/.test(requestedYear) && !annualReportYears.includes(requestedYear)) {
    annualReportYears.push(requestedYear);
    annualReportYears.sort((a, b) => b.localeCompare(a));
  }
  const annualReportYear = getDefaultPortfolioAnnualReportYear(
    annualReportYears,
    requestedYear
  );
  const performanceParam = resolvedSearchParams?.performanceYear;
  const explicitYear = Array.isArray(performanceParam) ? performanceParam[0] : performanceParam;
  return (
    <PropertyDetailPage
      section={section}
      scene={property.scene}
      requestedPerformanceYear={explicitYear ?? requestedYear}
      annualReportYear={annualReportYear}
      annualReportYears={annualReportYears}
      initialReviewMonth={getRequestedReviewMonth(resolvedSearchParams)}
      property={property}
      propertyOptions={propertyOptions}
    />
  );
}
