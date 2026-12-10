import { notFound } from "next/navigation";
import { PropertySettingsPane } from "@/components/real-estate/PropertySettings";
import { getPropertyValuationUsageStatus } from "@/lib/valuations/property-valuation-usage";
import { getPropertyPageMetadata } from "../../property-metadata";

const panelTitles = new Map([
  ["information", "Property information"],
  ["edit", "Edit property"],
  ["bank", "Bank connections"],
  ["valuation", "Property valuation"],
  ["photo", "Cover photo"]
]);

interface SettingsPageProps {
  params: Promise<{ assetId: string; panel?: string[] }>;
}

export async function generateMetadata({ params }: SettingsPageProps) {
  const { panel } = await params;
  const title = panel?.length ? panelTitles.get(panel[0]) : "Property settings";
  return getPropertyPageMetadata(params, title ?? "Property settings");
}

export default async function SettingsPage({ params }: SettingsPageProps) {
  const { panel = [] } = await params;
  const page = panel[0] ?? "information";
  if (panel.length > 1 || !panelTitles.has(page)) notFound();
  return <PropertySettingsPane panel={page} valuationUsage={page === "valuation" ? await getPropertyValuationUsageStatus() : undefined}/>;
}
