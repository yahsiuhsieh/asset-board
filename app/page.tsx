import { OverviewDashboard } from "@/components/dashboard/OverviewDashboard";
import { getPortfolioProperties } from "@/lib/real-estate";

import { getOverviewSampleAssets } from "@/lib/e2e-fixtures";

export const metadata = { title: "Household overview" };

export const dynamic = "force-dynamic";

export default async function Home() {
  const { properties: realEstateAssets } = await getPortfolioProperties("overview");

  const samples = getOverviewSampleAssets();
  return <OverviewDashboard assets={[...realEstateAssets, ...samples]} sampleClasses={samples.map(asset => asset.type)} />;
}
