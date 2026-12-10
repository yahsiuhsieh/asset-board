import { notFound } from "next/navigation";
import { PropertySettingsPane } from "@/components/real-estate/PropertySettings";
import { getPropertyValuationUsageStatus } from "@/lib/valuations/property-valuation-usage";

export default async function SettingsPage({ params }: { params: Promise<{ panel?: string[] }> }) {
  const { panel = [] } = await params;
  const page = panel[0] ?? "information";
  if (panel.length > 1 || !["information", "edit", "bank", "valuation", "photo"].includes(page)) notFound();
  return <PropertySettingsPane panel={page} valuationUsage={page === "valuation" ? await getPropertyValuationUsageStatus() : undefined}/>;
}
