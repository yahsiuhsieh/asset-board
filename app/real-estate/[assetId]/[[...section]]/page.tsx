import { notFound } from "next/navigation";

import { PropertyDetailPage } from "@/components/real-estate/PropertyDetailPage";
import { getPropertyPageData, getPropertyOptions } from "@/lib/real-estate";
import { getCurrentMonth } from "@/lib/real-estate-expenses";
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

  return reviewMonth && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(reviewMonth) ? reviewMonth : undefined;
}

export default async function RealEstatePropertyPage({
  params,
  searchParams
}: PageProps) {
  const [{ assetId, section: segments = [] }, resolvedSearchParams] = await Promise.all([params, searchParams]);
  const section = segments[0] ?? "performance";
  if (segments.length > 1 || (section !== "performance" && section !== "monthly-review" && section !== "financial-details")) notFound();
  const reviewMonth = getRequestedReviewMonth(resolvedSearchParams) ?? getCurrentMonth();
  const [property, propertyOptions] = await Promise.all([
    getPropertyPageData(assetId, section, reviewMonth),
    section === "monthly-review" ? getPropertyOptions() : []
  ]);

  if (!property) {
    notFound();
  }

  const annualReportYears = getPortfolioAnnualReportYears(section === "performance" ? [property] : []);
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
      reviewMonth={reviewMonth}
      property={property}
      propertyOptions={propertyOptions}
    />
  );
}
