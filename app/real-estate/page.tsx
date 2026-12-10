import { firstParam } from "@/lib/query-params";
import { RealEstateListPage } from "@/components/real-estate/RealEstateListPage";
import { getPortfolioProperties } from "@/lib/real-estate";

export const metadata = { title: "Property portfolio" };

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams?: Promise<{
    annualReportYear?: string | string[];
  }>;
}

export default async function RealEstatePage({ searchParams }: PageProps) {
  const query = await searchParams;
  const { properties, annualReportYear, annualReportYears } = await getPortfolioProperties("portfolio", firstParam(query?.annualReportYear));

  return (
    <RealEstateListPage
      annualReportYear={annualReportYear}
      annualReportYears={annualReportYears}
      properties={properties}
    />
  );
}
