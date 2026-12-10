import { notFound } from "next/navigation";
import { MonthlyReviewWorkspace } from "@/components/real-estate/MonthlyReviewWorkspace";
import s from "@/components/real-estate/detail.module.css";
import { getCurrentMonth, parseMonthKey } from "@/lib/months";
import { firstParam, type QueryParams } from "@/lib/query-params";
import { getPropertyOptions, getPropertyPageData } from "@/lib/real-estate";
import { getMonthlyDataCoverageAssessment } from "@/lib/real-estate-data-coverage";
import { getMonthlyReviewAssessment } from "@/lib/real-estate-monthly-review";

import { getPropertyPageMetadata } from "../../property-metadata";

export function generateMetadata({ params }: { params: Promise<{ assetId: string }> }) {
  return getPropertyPageMetadata(params, "Monthly Review");
}

export default async function MonthlyReviewPage({ params, searchParams }: {
  params: Promise<{ assetId: string }>;
  searchParams: Promise<QueryParams>;
}) {
  const [{ assetId }, query] = await Promise.all([params, searchParams]);
  const reviewMonth = parseMonthKey(firstParam(query.reviewMonth)) ?? getCurrentMonth();
  const [property, propertyOptions] = await Promise.all([
    getPropertyPageData(assetId, "monthly-review", reviewMonth),
    getPropertyOptions()
  ]);
  if (!property) notFound();

  return <section className={s.pageBody} id="monthly-review">
    <MonthlyReviewWorkspace
      assessment={getMonthlyReviewAssessment(property, reviewMonth)}
      coverage={getMonthlyDataCoverageAssessment(property, reviewMonth)}
      property={property}
      propertyOptions={propertyOptions}
    />
  </section>;
}
