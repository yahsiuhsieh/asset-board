import { notFound } from "next/navigation";
import { FinancialDetails } from "@/components/real-estate/FinancialDetails";
import s from "@/components/real-estate/detail.module.css";
import { calculateMonthlyNetCashFlow, calculatePropertyEquity } from "@/lib/calculations";
import { getPropertyPageData } from "@/lib/real-estate";

import { getPropertyPageMetadata } from "../../property-metadata";

export function generateMetadata({ params }: { params: Promise<{ assetId: string }> }) {
  return getPropertyPageMetadata(params, "Financial Details");
}

export default async function FinancialDetailsPage({ params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const property = await getPropertyPageData(assetId, "financial-details");
  if (!property) notFound();

  return <div className={s.pageBody}>
    <FinancialDetails property={property} equity={calculatePropertyEquity(property)} netCashFlow={calculateMonthlyNetCashFlow(property)}/>
  </div>;
}
